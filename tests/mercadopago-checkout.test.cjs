const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const mp=require('../lib/mercadopago-checkout.ts');
const id='ORD01JQ4S4KY8HWQ6NA5PXB65B3D3';
test('autentica order e request id e rejeita adulteração, replay antigo e order de teste',()=>{
 const ts='1700000000000',req='req-test',secret='fixture',agora=Number(ts);
 const hash=crypto.createHmac('sha256',secret).update('id:'+id.toLowerCase()+';request-id:'+req+';ts:'+ts+';').digest('hex');
 const h='ts='+ts+',v1='+hash;
 assert(mp.assinaturaMercadoValida(id,req,h,secret,agora));
 assert(!mp.assinaturaMercadoValida(id,'outro',h,secret,agora));
 assert(!mp.assinaturaMercadoValida(id,req,h,secret,agora+600001));
 assert(!mp.assinaturaMercadoValida('ORDTST000000000000',req,h,secret,agora));
});
test('somente order BRL creditada, valor integral e referência válida',()=>{
 const o={id,type:'online',status:'processed',status_detail:'accredited',currency:'BRL',external_reference:'botica-7',total_amount:'14.50',total_paid_amount:'14.50'};
 assert.deepEqual(mp.pagamentoMercadoConfirmado(o),{p_pedido_id:7,p_pagamento_id:'MP-'+id,p_valor:14.5});
 assert.equal(mp.pagamentoMercadoConfirmado({...o,status:'processing'}),null);
 assert.equal(mp.pagamentoMercadoConfirmado({...o,currency:'USD'}),null);
 assert.equal(mp.pagamentoMercadoConfirmado({...o,external_reference:'outro-7'}),null);
 assert.throws(()=>mp.pagamentoMercadoConfirmado({...o,total_paid_amount:'10.00'}));
});
test('order soma frete e produto, referencia e idempotência, sem segredo no payload',async()=>{
 const env={PAGAMENTO_MERCADO:'fixture',MERCADO_PAGO_WEBHOOK_SECRET:'fixture',NEXT_PUBLIC_SITE_URL:'https://example.test',VERCEL_ENV:'production'};
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]])),old=global.fetch;
 try{
 Object.assign(process.env,env);assert(mp.mercadoPagoConfigurado());process.env.VERCEL_ENV='preview';assert(!mp.mercadoPagoConfigurado());process.env.VERCEL_ENV='production';
 global.fetch=async(url,opts)=>{
 assert.equal(url,'https://api.mercadopago.com/v1/orders');assert.match(opts.headers['X-Idempotency-Key'],/^[a-f0-9-]{36}$/);
 const body=JSON.parse(opts.body);assert.equal(body.total_amount,'14.50');assert.equal(body.items[0].unit_price,'10.00');assert.equal(body.items[1].unit_price,'4.50');assert.equal(body.external_reference,'botica-7');assert.equal(body.config.online.auto_return,'approved');assert(!opts.body.includes('fixture'));
 return {ok:true,json:async()=>({id,external_reference:'botica-7',checkout_url:'https://www.mercadopago.com.br/checkout/v1/redirect?order_id='+id})};
 };
 assert.equal((await mp.criarOrderMercadoPago(7,'buyer@example.test',[{nome:'Item',quantidade:1,preco_unitario:10}],4.5,14.5)).id,id);
 await assert.rejects(()=>mp.criarOrderMercadoPago(7,'buyer@example.test',[{nome:'Item',quantidade:1,preco_unitario:10}],4.5,10));
 }finally{global.fetch=old;for(const [k,v]of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
