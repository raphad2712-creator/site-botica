# Stripe — preparação condicional (não ativada)

**Antes de tudo:** a Botica tem catálogo de cápsulas e produtos de farmácia, além de fluxo de receitas. As restrições da Stripe para farmácias on-line e medicamentos são relevantes no Brasil. Não altere a classificação do negócio nem ative a Stripe sem confirmação expressa de que a empresa e o catálogo são elegíveis. Consulte https://stripe.com/br/legal/restricted-businesses e https://support.stripe.com/questions/prohibited-and-restricted-businesses-list-faqs?locale=pt-BR. Se não houver autorização, mantenha o provedor atual e procure um que aceite a atividade.

## Configuração (somente se autorizada)
1. Conclua o cadastro de produção com os dados reais da Botica.
2. Confirme com a Stripe a elegibilidade do catálogo. Verifique as formas de pagamento: https://dashboard.stripe.com/settings/payment_methods. Pix é opcional e exige habilitação.
3. Revise esta PR e execute a suíte de testes em ambiente isolado. Não use o Supabase ou chaves reais da loja em Preview.
4. Depois de revisar e publicar o código mantendo o PagBank como padrão, crie destino webhook no painel Stripe: https://dashboard.stripe.com/webhooks. Escolha eventos `checkout.session.completed` e `checkout.session.async_payment_succeeded`; URL: https://www.boticabioenergetica.com.br/api/stripe/webhook.
5. Copie a chave secreta do webhook (whsec_) e chave de produção (sk_live_ ou chave restrita rk_live_ com permissão para criar sessões Checkout) para a Vercel: https://vercel.com/raphael-46ec/site-botica/settings/environment-variables. Escopo Production; as chaves são Secret. Nunca envie por chat ou GitHub.
6. Configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PIX_ENABLED=false` (true somente se Pix liberado), `STRIPE_ATIVIDADE_AUTORIZADA=true` somente com autorização formal, `MODO_PEDIDO_TESTE=false`, e confirme `NEXT_PUBLIC_SITE_URL=https://www.boticabioenergetica.com.br`. Por fim, `PAYMENT_PROVIDER=stripe`. Redeploy. Não é necessária chave publicável nesse fluxo de redirecionamento hospedado.
7. Verifique frete, estoque e segurança Supabase. Valide o webhook e a compra ponta a ponta antes de liberar ao público; não marque pedidos como pagos pela URL de retorno. O adaptador é somente produção; testes simulados não cobram dinheiro e não confirmam pedidos reais.
8. Para voltar ao PagBank, defina `PAYMENT_PROVIDER=pagbank` e redeploy. Não exclua o webhook ou as chaves enquanto houver pagamentos Stripe pendentes.

A versão preparada continua usando a rotina existente de confirmação e baixa de estoque do Supabase e os avisos de novos pedidos via Brevo. Parcelamento em 6x sem juros não é prometido pela Stripe nesta configuração. Estornos, expiração e reconciliação manual de cobranças pendentes ainda precisam de processo operacional; não há teste ponta a ponta com credenciais reais neste PR.
