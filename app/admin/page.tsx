import { usuarioAdminAutorizado } from "@/lib/admin-access";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { AdminProducts } from "./products";
import type { Produto } from "@/lib/types";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { AdminAftercare } from "./aftercare";
import { AdminTabs } from "./tabs";
import { AdminNewsletter } from "./newsletter";
import { AdminRecipes } from "./recipes";
import { Icon } from "@/components/ui-icon";

export default async function AdminPage() {
  const supabase = await criarClienteServidor();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/admin/login");

  if (!await usuarioAdminAutorizado(auth.user, supabase)) redirect("/admin/login");

  const admin = criarClienteAdmin();
  const { data, error: produtosError } = await admin.from("produtos").select("*").order("id");
  const [{ data: pedidos, error: pedidosError }, { data: solicitacoes, error: solicitacoesError }, { count: totalInscritos, error: newsletterError }, { data: receitas, error: receitasError }] = await Promise.all([
    admin.from("pedidos").select("id,usuario_id,endereco_id,total,status,pagamento_id,status_entrega,transportadora,codigo_rastreio,link_rastreio,criado_em,endereco:enderecos(cep,rua,numero,complemento,bairro,cidade,estado)").order("criado_em", { ascending: false }).limit(50),
    admin.from("solicitacoes_pos_venda").select("id,pedido_id,tipo,motivo,detalhes,status,resposta_admin,criado_em").order("criado_em", { ascending: false }).limit(50),
    admin.from("newsletter_inscritos").select("id", { count: "exact", head: true }).eq("ativo", true),
    admin.from("receitas").select("id,usuario_id,observacao,resposta_admin,status,status_entrega,transportadora,codigo_rastreio,link_rastreio,criado_em").order("criado_em", { ascending: false }).limit(50),
  ]);
  const falhas = [produtosError && "Produtos", pedidosError && "Pedidos", solicitacoesError && "Pós-venda", newsletterError && "Comunicados", receitasError && "Receitas"].filter(Boolean);
  const produtos = (data ?? []) as Produto[];
  const pedidosBase = pedidos ?? [];
  const receitasBase = receitas ?? [];
  const usuariosIds = [...new Set([...pedidosBase.map((pedido) => pedido.usuario_id), ...receitasBase.map((receita) => receita.usuario_id)].filter(Boolean))];
  const { data: perfisClientes } = usuariosIds.length
    ? await admin.from("perfil_clientes").select("usuario_id,nome,cpf,telefone,cep,rua,numero,complemento,bairro,cidade,estado").in("usuario_id", usuariosIds)
    : { data: [] };
  const perfisPorUsuario = new Map((perfisClientes ?? []).map((perfil) => [perfil.usuario_id, perfil]));
  const emails = await Promise.all(usuariosIds.map(async (id) => {
    const { data: usuario } = await admin.auth.admin.getUserById(id);
    return [id, usuario.user?.email ?? ""] as const;
  }));
  const emailsPorUsuario = new Map(emails);
  const pedidosLista = pedidosBase.map((pedido) => ({
    ...pedido,
    endereco: Array.isArray(pedido.endereco) ? (pedido.endereco[0] ?? null) : pedido.endereco,
    cliente: { ...perfisPorUsuario.get(pedido.usuario_id), email: emailsPorUsuario.get(pedido.usuario_id) || "" },
  }));
  const receitasLista = receitasBase.map((receita) => ({ ...receita, cliente: { ...perfisPorUsuario.get(receita.usuario_id), email: emailsPorUsuario.get(receita.usuario_id) || "" } }));
  const solicitacoesLista = solicitacoes ?? [];
  const pendentes = solicitacoesLista.filter((item) => item.status !== "concluida").length;
  const pedidosParaPreparar = pedidosLista.filter((pedido) => ["pago", "aprovado"].includes(pedido.status) && pedido.status_entrega !== "entregue").length;
  const receitasParaAnalisar = receitasLista.filter((item) => item.status === "em_analise").length;
  const totalPendencias = pedidosParaPreparar + receitasParaAnalisar + pendentes;
  return <main className="admin-dashboard" data-admin-tab="overview">
    <header className="admin-dashboard-hero">
      <div><small>GESTÃO BOTICA</small><h1>Painel administrativo</h1><p>Produtos, entregas e atendimento organizados em um só lugar.</p></div>
      <a href="/">VER LOJA <Icon name="arrow-up-right" /></a>
    </header>
    {falhas.length > 0 && <p role="alert" className="form-message">Não foi possível carregar: {falhas.join(", ")}. Atualize a página antes de tomar decisões com base nestes dados.</p>}
    <AdminTabs numeros={{ deliveries: pedidosParaPreparar, requests: pendentes, recipes: receitasParaAnalisar }} />
    <section className={`admin-pending-summary ${totalPendencias ? "has-pending" : "is-clear"}`} aria-live="polite">
      <span><Icon name={totalPendencias ? "document" : "check"} /></span><div><strong>{totalPendencias ? `${totalPendencias} ${totalPendencias === 1 ? "ação precisa" : "ações precisam"} da sua atenção` : falhas.length ? "Dados incompletos" : "Tudo em dia por aqui"}</strong><p>{totalPendencias ? "Use os números vermelhos no menu para encontrar rapidamente o que está pendente." : "Quando chegar um pedido, receita ou solicitação, o aviso aparecerá neste painel."}</p></div>
    </section>
    <section className="admin-overview" id="visao-geral">
      <a href="#admin-deliveries"><span><Icon name="truck" /></span><div><small>PEDIDOS PARA PREPARAR</small><strong>{pedidosParaPreparar}</strong><p>Abrir pedidos <Icon name="arrow-up-right" /></p></div></a>
      <a href="#admin-recipes"><span><Icon name="document" /></span><div><small>RECEITAS PARA ANALISAR</small><strong>{receitasParaAnalisar}</strong><p>Abrir receitas <Icon name="arrow-up-right" /></p></div></a>
      <a href="#admin-requests"><span><Icon name="clock" /></span><div><small>PÓS-VENDA PENDENTE</small><strong>{pendentes}</strong><p>Abrir solicitações <Icon name="arrow-up-right" /></p></div></a>
      <a href="#admin-products"><span><Icon name="leaf" /></span><div><small>PRODUTOS ATIVOS</small><strong>{produtos.filter((produto) => produto.ativo).length}</strong><p>Gerenciar produtos <Icon name="arrow-up-right" /></p></div></a>
    </section>
    <AdminProducts produtosIniciais={produtos} />
    <AdminAftercare pedidos={pedidosLista} solicitacoes={solicitacoesLista} receitasAprovadas={receitasLista.filter((item) => item.status === "aprovada")} />
    <AdminNewsletter total={totalInscritos ?? 0} />
    <AdminRecipes receitas={receitasLista.filter((item) => item.status !== "aprovada")} erroConfiguracao={receitasError ? "O banco ainda não está preparado para receber receitas. Execute supabase/receitas.sql no SQL Editor do Supabase." : undefined} />
  </main>;
}
