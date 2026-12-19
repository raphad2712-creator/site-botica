import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export function tokenMercadoPago() {
  return (process.env.PAGAMENTO_MERCADO || process.env.MERCADO_PAGO_ACCESS_TOKEN || "").trim();
}
export function mercadoPagoConfigurado() {
  return Boolean(tokenMercadoPago() && process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim())
    && process.env.VERCEL_ENV !== "preview" && /^https:\/\//.test(process.env.NEXT_PUBLIC_SITE_URL || "");
}

function centavos(valor: unknown): number {
  if (typeof valor !== "number" && typeof valor !== "string") throw new Error("VALOR_INVALIDO");
  if (!/^\d+(\.\d{1,2})?$/.test(String(valor))) throw new Error("VALOR_INVALIDO");
  const cents = Math.round(Number(valor)*100);
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error("VALOR_INVALIDO");
  return cents;
}
const reais = (cents: number) => (cents/100).toFixed(2);
export const idMercadoValido = (id: unknown): id is string => typeof id === "string" && /^ORD(?!TST)[A-Z0-9]{10,90}$/i.test(id);
type Item = { nome: string; quantidade: number; preco_unitario: number };
export async function criarOrderMercadoPago(pedidoId: number, email: string, itens: Item[], frete: number, total: number) {
  if (!mercadoPagoConfigurado()) throw new Error("PAGAMENTO_NAO_CONFIGURADO");
  const origem = new URL(process.env.NEXT_PUBLIC_SITE_URL!).origin;
  const linhas = itens.map(i=>({title:i.nome.slice(0,200),quantity:i.quantidade,unit_price:reais(centavos(i.preco_unitario))}));
  if (frete > 0) linhas.push({title:"Frete",quantity:1,unit_price:reais(centavos(frete))});
  if (!linhas.length || linhas.some(i=>!Number.isSafeInteger(i.quantity)||i.quantity<1) || linhas.reduce((s,i)=>s+centavos(i.unit_price)*i.quantity,0)!==centavos(total) || centavos(total)<=0) throw new Error("CHECKOUT_RECUSADO");
  const dados = {
    type:"online", processing_mode:"manual", capture_mode:"automatic_async",
    total_amount:reais(centavos(total)), external_reference:`botica-${pedidoId}`,
    payer:{email}, items:linhas,
    config:{online:{
      success_url:`${origem}/pagamento/retorno?pedido=${pedidoId}&resultado=pendente`,
      failure_url:`${origem}/pagamento/retorno?pedido=${pedidoId}&resultado=falha`,
      pending_url:`${origem}/pagamento/retorno?pedido=${pedidoId}&resultado=pendente`,auto_return:"approved",
    },payment_method:{max_installments:6}},
  };
  const resp=await fetch("https://api.mercadopago.com/v1/orders",{
    method:"POST",headers:{Authorization:`Bearer ${tokenMercadoPago()}`,"Content-Type":"application/json",Accept:"application/json","X-Idempotency-Key":randomUUID()},
    body:JSON.stringify(dados),signal:AbortSignal.timeout(15000),
  });
  const order=await resp.json();
  if (!resp.ok || !idMercadoValido(order.id) || order.external_reference!==dados.external_reference || typeof order.checkout_url!=="string") {
    console.error("ERRO_CHECKOUT_MERCADO_PAGO",{status:resp.status,pedidoId});
    throw new Error("CHECKOUT_RECUSADO");
  }
  const url=new URL(order.checkout_url);
  if (url.protocol!=="https:" || !["www.mercadopago.com.br","mercadopago.com.br"].includes(url.hostname) || url.username || url.password || url.port) throw new Error("CHECKOUT_RECUSADO");
  return { id:order.id as string, url:url.href };
}

export function assinaturaMercadoValida(id: string, requestId: string|null, signature: string|null, secret: string, agora=Date.now()) {
  if (!idMercadoValido(id)||!requestId||!signature||!secret || !/^[a-zA-Z0-9_-]{1,160}$/.test(requestId)) return false;
  const partes=signature.split(",").map(p=>p.trim());
  const ts=partes.filter(p=>p.startsWith("ts="));
  const v1=partes.filter(p=>p.startsWith("v1="));
  if(ts.length!==1||v1.length!==1)return false;
  const t=ts[0].slice(3),hash=v1[0].slice(3);
  if(!/^\d{10}$|^\d{13}$/.test(t)||! /^[a-f0-9]{64}$/i.test(hash))return false;
  const ms=t.length===10?Number(t)*1000:Number(t);
  if(Math.abs(agora-ms)>600000)return false;
  const esperado=createHmac("sha256",secret).update(`id:${id.toLowerCase()};request-id:${requestId};ts:${t};`).digest();
  return timingSafeEqual(esperado,Buffer.from(hash,"hex"));
}

export async function consultarOrderMercado(id:string) {
  if(!idMercadoValido(id)||!tokenMercadoPago())throw new Error("ORDER_INVALIDA");
  const resp=await fetch(`https://api.mercadopago.com/v1/orders/${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${tokenMercadoPago()}`,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!resp.ok)throw new Error("CONSULTA_ORDER_FALHOU");
  const order=await resp.json();
  if(order.id!==id)throw new Error("ORDER_INVALIDA");
  return order;
}
export function pagamentoMercadoConfirmado(order:any) {
  if(!idMercadoValido(order?.id)||order.type!=="online"||order.status!=="processed"||order.status_detail!=="accredited"||order.currency!=="BRL")return null;
  const ref=/^botica-([1-9]\d*)$/.exec(order.external_reference??"");
  if(!ref)return null;
  const pedido=Number(ref[1]),valor=centavos(order.total_paid_amount);
  if(!Number.isSafeInteger(pedido)||valor<=0||valor!==centavos(order.total_amount))throw new Error("VALOR_INVALIDO");
  return {p_pedido_id:pedido,p_pagamento_id:`MP-${order.id}`,p_valor:valor/100};
}
