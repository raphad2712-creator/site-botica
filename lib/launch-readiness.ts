import { stripeConfigurada } from "@/lib/stripe-checkout";
import { criarClienteAdmin } from "@/lib/supabase/admin";

export function pagamentosProducaoConfigurados() {
  const provedorPronto = process.env.PAYMENT_PROVIDER === "stripe" ? stripeConfigurada() : Boolean(process.env.PAGBANK_TOKEN || process.env.PAGAMENTO_TOKEN) && process.env.PAGBANK_SANDBOX === "false";
  return provedorPronto && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
    && process.env.MODO_PEDIDO_TESTE !== "true"
    && Boolean(process.env.FRETE_BOTICA_ENVIO || process.env.MELHOR_ENVIO_TOKEN || process.env.MELHOR_ENVIO_KEY || process.env.FRETE_TABELA_APROVADA === "true");
}


export function pendenciasConfiguracaoLoja() {
  const pendencias: string[] = [];
  if (process.env.PAYMENT_PROVIDER === "stripe") {
    if (!stripeConfigurada()) pendencias.push("Confirmar a autorização da atividade comercial pela Stripe e configurar chave de produção, webhook e URL HTTPS.");
  } else {
  if (!process.env.PAGBANK_TOKEN && !process.env.PAGAMENTO_TOKEN) pendencias.push("Configurar o token do PagBank na produção da Vercel.");
  if (process.env.PAGBANK_SANDBOX !== "false") pendencias.push("Definir PAGBANK_SANDBOX como false para produção.");
  }
  if (process.env.MODO_PEDIDO_TESTE === "true") pendencias.push("Desativar MODO_PEDIDO_TESTE na produção.");
  if (!process.env.FRETE_BOTICA_ENVIO && !process.env.MELHOR_ENVIO_TOKEN && !process.env.MELHOR_ENVIO_KEY && process.env.FRETE_TABELA_APROVADA !== "true") pendencias.push("Configurar FRETE_BOTICA_ENVIO ou aprovar FRETE_TABELA_APROVADA.");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) pendencias.push("Configurar SUPABASE_SERVICE_ROLE_KEY no servidor.");
  return pendencias;
}

export async function segurancaBancoPronta() {
  try {
    const { data, error } = await criarClienteAdmin().rpc("seguranca_lancamento_pronta");
    return !error && data === true;
  } catch { return false; }
}

export async function comprasLiberadas() {
  return pagamentosProducaoConfigurados() && await segurancaBancoPronta();
}

export const mensagemManutencao = "Estamos finalizando uma atualização. Tente novamente mais tarde ou fale com a Botica.";
