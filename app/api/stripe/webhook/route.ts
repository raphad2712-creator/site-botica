import { NextResponse } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { segurancaBancoPronta } from "@/lib/launch-readiness";
import { assinaturaStripeValida, pagamentoStripeConfirmado } from "@/lib/stripe-checkout";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const segredo = process.env.STRIPE_WEBHOOK_SECRET;
  if (!segredo || process.env.VERCEL_ENV === "preview") return NextResponse.json({ erro: "Indisponível" }, { status: 503 });
  try {
    if (Number(request.headers.get("content-length")) > 262144) return NextResponse.json({ erro: "Notificação muito grande" }, { status: 413 });
    const bruto = await request.text();
    if (Buffer.byteLength(bruto) > 262144) return NextResponse.json({ erro: "Notificação muito grande" }, { status: 413 });
    if (!assinaturaStripeValida(bruto, request.headers.get("stripe-signature"), segredo)) return NextResponse.json({ erro: "Assinatura inválida" }, { status: 401 });
    const pagamento = pagamentoStripeConfirmado(JSON.parse(bruto));
    if (!pagamento) return NextResponse.json({ recebido: true });
    if (!await segurancaBancoPronta()) return NextResponse.json({ erro: "Banco indisponível" }, { status: 503 });
    const { error } = await criarClienteAdmin().rpc("confirmar_pagamento", pagamento);
    if (error) throw error;
    return NextResponse.json({ recebido: true });
  } catch {
    console.error("ERRO_WEBHOOK_STRIPE");
    return NextResponse.json({ erro: "Falha no processamento" }, { status: 500 });
  }
}
