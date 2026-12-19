const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {assinaturaStripeValida,pagamentoStripeConfirmado,stripeConfigurada,criarCheckoutStripe}=require('../lib/stripe-checkout.ts');
test('assinatura válida, adulteração, expiração e assinatura alternativa',()=>{
 const t=12345, raw='{}', secret='fixture';
 const sig=crypto.createHmac('sha256',secret).update(t+'.'+raw).digest('hex');
 assert(stripeCheckoutSignature(raw,'t='+t+',v1='+sig,secret,t));
 assert(!stripeCheckoutSignature(raw+' ','t='+t+',v1='+sig,secret,t));
 assert(!stripeCheckoutSignature(raw,'t='+t+',v1='+sig,secret,t+301));
 assert(stripeCheckoutSignature(raw,'t='+t+',v1=bad,v1='+sig,secret,t));
});
function stripeCheckoutSignature(...args){return assinaturaStripeValida(...args)}
test('somente sessão real paga e vinculada a pedido é confirmada',()=>{
 const s={object:'checkout.session',livemode:true,mode:'payment',payment_status:'paid',currency:'brl',metadata:{origem:'botica-checkout',pedido_id:'7'},client_reference_id:'7',amount_total:1450,payment_intent:'pi_fixture'};
 const event={livemode:true,type:'checkout.session.completed',data:{object:s}};
 assert.deepEqual(pagamentoStripeConfirmado(event),{p_pedido_id:7,p_pagamento_id:'pi_fixture',p_valor:14.5});
 assert.equal(pagamentoStripeConfirmado({...event,livemode:false}),null);
 assert.equal(pagamentoStripeConfirmado({...event,data:{object:{...s,payment_status:'unpaid'}}}),null);
 assert.equal(pagamentoStripeConfirmado({...event,data:{object:{...s,metadata:{}}}}),null);
 assert.throws(()=>pagamentoStripeConfirmado({...event,data:{object:{...s,client_reference_id:'8'}}}));
});
test('checkout exige autorização, chave real, webhook, URL e exclui preview; cobra preço e frete calculados',async()=>{
 const vars={STRIPE_ATIVIDADE_AUTORIZADA:'true',STRIPE_SECRET_KEY:'sk_live_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',NEXT_PUBLIC_SITE_URL:'https://example.test',VERCEL_ENV:'production'};
 const old=Object.fromEntries([...Object.keys(vars),'STRIPE_PIX_ENABLED'].map(k=>[k,process.env[k]]));
 const fetchOld=global.fetch;
 try{
 Object.assign(process.env,vars);assert(stripeConfigurada());
 process.env.STRIPE_ATIVIDADE_AUTORIZADA='false';assert(!stripeConfigurada());process.env.STRIPE_ATIVIDADE_AUTORIZADA='true';
 process.env.VERCEL_ENV='preview';assert(!stripeConfigurada());process.env.VERCEL_ENV='production';
 process.env.STRIPE_SECRET_KEY='sk_test_fixture';assert(!stripeConfigurada());process.env.STRIPE_SECRET_KEY=vars.STRIPE_SECRET_KEY;
 global.fetch=async(url,o)=>{assert.equal(url,'https://api.stripe.com/v1/checkout/sessions');assert.equal(o.body.get('line_items[0][price_data][unit_amount]'),'1000');assert.equal(o.body.get('line_items[1][price_data][unit_amount]'),'450');return {ok:true,json:async()=>({livemode:true,url:'https://checkout.stripe.com/c/pay/test'})}};
 assert.equal(await criarCheckoutStripe(7,'test@example.test',[{nome:'Teste',quantidade:1,preco_unitario:10}],4.5,14.5,true),'https://checkout.stripe.com/c/pay/test');
 await assert.rejects(()=>criarCheckoutStripe(7,'test@example.test',[{nome:'Teste',quantidade:1,preco_unitario:10}],4.5,1,true));
 process.env.STRIPE_PIX_ENABLED='false';
 await assert.rejects(()=>criarCheckoutStripe(7,'test@example.test',[{nome:'Teste',quantidade:1,preco_unitario:10}],4.5,14.5,false));
 }finally{global.fetch=fetchOld;for(const [k,v]of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
