# Mercado Pago Checkout Pro (Orders API)
1. Use a aplicação Botica Checkout 2026, API de Orders, e confirme a elegibilidade dos produtos e atividade comercial junto ao Mercado Pago.
2. Na Vercel, o token de produção fica em PAGAMENTO_MERCADO (ou MERCADO_PAGO_ACCESS_TOKEN). Nunca envie token por chat, GitHub ou frontend. Em teste, use conta e banco separados.
3. Em Configuração de webhooks, ambiente Produção, URL https://www.boticabioenergetica.com.br/api/mercadopago/webhook e evento Order (Mercado Pago). Salve e copie a assinatura secreta para MERCADO_PAGO_WEBHOOK_SECRET (Production, Secret).
4. Verifique a integração em ambiente isolado antes da ativação. A implementação de produção rejeita orders ORDTST e notificações de teste. A simulação genérica do painel pode retornar erro com IDs fictícios.
5. Após a validação completa, defina PAYMENT_PROVIDER=mercadopago, MODO_PEDIDO_TESTE=false e redeploy. Preserve a URL oficial, Supabase, Melhor Envio, Brevo e PagBank. Não forneça credenciais de produção para Preview.
6. O site cria order com preços e frete calculados no servidor; o comprador escolhe o meio no Checkout Pro. Até seis parcelas, sem garantia de juros zero. O webhook valida a assinatura e consulta a API antes de confirmar o valor e a order vinculada ao pedido. O RPC existente reduz o estoque de forma transacional e idempotente. Não se confirma por URL de retorno.
7. Se necessário, volte PAYMENT_PROVIDER=pagbank e redeploy. Preserve o webhook e segredos de Mercado Pago para processar pedidos pendentes. Estornos, chargebacks e expirações devem ser acompanhados no painel do provedor; esta versão não os automatiza.
Documentação: https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/overview
