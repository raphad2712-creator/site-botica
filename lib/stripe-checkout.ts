import { createHmac, timingSafeEqual } from "node:crypto";

export function stripeConfigurada() {
  return process.env.STRIPE_ATIVIDADE_AUTORIZADA === "true"
    && /^(sk|rk)_live_.+/.test(process.env.STRIPE_SECRET_KEY || "")
    && /^whsec_.+/.test(process.env.STRIPE_WEBHOOK_SECRET || "")
    && /^https:\/\//.test(process.env.NEXT_PUBLIC_SITE_URL || "")
    && process.env.VERCEL_ENV !== "preview";
}

type Item = { nome: string; quantidade: number; preco_unitario: number };
export async function criarCheckoutStripe(pedido: number, email: string, itens: Item[], frete: number, total: number, cartao: boolean) {
  if (!stripeConfigurada() || (!cartao && process.env.STRIPE_PIX_ENABLED !== "true")) throw new Error("PAGAMENTO_NAO_CONFIGURADO");
  const origem = new URL(process.env.NEXT_PUBLIC_SITE_URL!).origin;
  const params = new URLSearchParams({
    mode: "payment", customer_email: email, client_reference_id: String(pedido),
    "metadata[origem]": "botica-checkout", "metadata[pedido_id]": String(pedido),
    "payment_method_types[0]": cartao ? "card" : "pix",
    success_url: `${origem}/pagamento/retorno?pedido=${pedido}&resultado=pendente`,
    cancel_url: `${origem}/pagamento/retorno?pedido=${pedido}&resultado=falha`,
  });
  const linhas = itens.map(i => ({ nome: i.nome, quantidade: i.quantidade, centavos: Math.round(i.preco_unitario * 100) }));
  if (frete > 0) linhas.push({ nome: "Frete", quantidade: 1, centavos: Math.round(frete * 100) });
  if (linhas.some(i => !Number.isSafeInteger(i.centavos) || i.centavos < 0 || !Number.isSafeInteger(i.quantidade) || i.quantidade < 1) || linhas.reduce((s,i)=>s+i.centavos*i.quantidade,0) !== Math.round(total*100)) throw new Error("CHECKOUT_RECUSADO");
  linhas.forEach((i,n) => {
    const p = `line_items[${n}]`;
    params.set(`${p}[quantity]`, String(i.quantidade));
    params.set(`${p}[price_data][currency]`, "brl");
    params.set(`${p}[price_data][unit_amount]`, String(i.centavos));
    params.set(`${p}[price_data][product_data][name]`, i.nome.slice(0, 200));
  });
  const resp = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": `botica-pedido-${pedido}` },
    body: params, signal: AbortSignal.timeout(20000),
  });
  const session = await resp.json();
  if (!resp.ok || session.livemode !== true || typeof session.url !== "string" || !session.url.startsWith("https://checkout.stripe.com/")) {
    console.error("ERRO_CHECKOUT_STRIPE", { status: resp.status, pedido, codigo: session?.error?.code });
    throw new Error("CHECKOUT_RECUSADO");
  }
  return session.url as string;
}

export function assinaturaStripeValida(raw: string, header: string | null, secret: string, agora = Math.floor(Date.now()/1000)) {
  if (!header || !secret) return false;
  const partes = header.split(",").map(p=>p.trim());
  const tempos = partes.filter(p=>p.startsWith("t="));
  if (tempos.length !== 1) return false;
  const t = tempos[0].slice(2);
  if (!/^\d+$/.test(t) || Math.abs(agora-Number(t)) > 300) return false;
  const esperado = createHmac("sha256", secret).update(t+"."+raw).digest();
  return partes.filter(p=>p.startsWith("v1=")).some(p=>{
    const v=p.slice(3);
    return /^[0-9a-f]{64}$/i.test(v) && timingSafeEqual(esperado, Buffer.from(v,"hex"));
  });
}

export function pagamentoStripeConfirmado(evento: any) {
  if (evento?.livemode !== true || !["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(evento.type)) return null;
  const s=evento.data?.object;
  if (s?.object !== "checkout.session" || s.livemode !== true || s.mode !== "payment" || s.payment_status !== "paid" || s.currency !== "brl" || s.metadata?.origem !== "botica-checkout") return null;
  const pedido = Number(s.metadata.pedido_id);
  if (!Number.isSafeInteger(pedido) || pedido<1 || String(pedido)!==s.client_reference_id || !Number.isSafeInteger(s.amount_total) || s.amount_total<=0 || typeof s.payment_intent!=="string" || !s.payment_intent.startsWith("pi_")) throw new Error("PAGAMENTO_INVALIDO");
  return { p_pedido_id: pedido, p_pagamento_id: s.payment_intent, p_valor: s.amount_total/100 };
}
