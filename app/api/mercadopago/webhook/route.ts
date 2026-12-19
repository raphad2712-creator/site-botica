import { NextResponse } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { segurancaBancoPronta } from "@/lib/launch-readiness";
import { assinaturaMercadoValida, consultarOrderMercado, pagamentoMercadoConfirmado, tokenMercadoPago } from "@/lib/mercadopago-checkout";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const secret=process.env.MERCADO_PAGO_WEBHOOK_SECRET?.trim();
  if(!secret||!tokenMercadoPago()||process.env.VERCEL_ENV==="preview")return NextResponse.json({erro:"Indisponível"},{status:503});
  const query=new URL(request.url).searchParams;
  const id=query.get("data.id") || "";
  if(!assinaturaMercadoValida(id,request.headers.get("x-request-id"),request.headers.get("x-signature"),secret))return NextResponse.json({erro:"Assinatura inválida"},{status:401});
  try {
    if(Number(request.headers.get("content-length"))>65536)return NextResponse.json({erro:"Notificação muito grande"},{status:413});
    const raw=await request.text();
    if(Buffer.byteLength(raw)>65536)return NextResponse.json({erro:"Notificação muito grande"},{status:413});
    const body=JSON.parse(raw);
    if(body.type!=="order"||body.live_mode!==true||body.data?.id!==id)return NextResponse.json({recebido:true});
    const pagamento=pagamentoMercadoConfirmado(await consultarOrderMercado(id));
    if(!pagamento)return NextResponse.json({recebido:true});
    if(!await segurancaBancoPronta())return NextResponse.json({erro:"Banco indisponível"},{status:503});
    const admin=criarClienteAdmin();
    const {data:pedido,error:erroPedido}=await admin.from("pedidos").select("pagamento_id").eq("id",pagamento.p_pedido_id).maybeSingle();
    if(erroPedido||!pedido||pedido.pagamento_id!==pagamento.p_pagamento_id)return NextResponse.json({erro:"Pedido não vinculado à order"},{status:503});
    const {error}=await admin.rpc("confirmar_pagamento",pagamento);
    if(error)throw error;
    return NextResponse.json({recebido:true});
  }catch{
    console.error("ERRO_WEBHOOK_MERCADO_PAGO");
    return NextResponse.json({erro:"Falha ao processar"},{status:500});
  }
}
