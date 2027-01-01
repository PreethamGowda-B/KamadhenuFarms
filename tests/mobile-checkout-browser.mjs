import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

// Actual storefront HTML and JS, with fake gateway/API responses. No real payment or network calls.
const html = readFileSync('index.html', 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const storefrontJS = readFileSync('public/script.js', 'utf8');
const css = readFileSync('public/styles.css', 'utf8');
const fixture = (scenario) => `
<script>
const scenario = ${JSON.stringify(scenario)};
localStorage.clear();
localStorage.setItem('kamadhenu_cart', JSON.stringify([{id:'p1',size:'1kg',qty:2}]));
if (scenario==='resume') {
  localStorage.setItem('kamadhenu_pending_order','KHF-ORD-FIXTURE');
  localStorage.setItem('kamadhenu_checkout_draft',JSON.stringify({activeRetryOrder:{orderNumber:'KHF-ORD-FIXTURE',orderAccessToken:'fixture-token'},savedAt:Date.now()}));
}
let created=0, retried=0, verified=0, stockReads=0, sdkStarts=0;
const reply=(data,status=200)=>Promise.resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
window.fetch=(url,options={})=>{
  const path=new URL(String(url),location.origin).pathname;
  if(path==='/api/products/inventory'){stockReads++;return reply({success:true,inventory:{}});}
  if(path==='/api/checkout/create-order'){created++;return reply({success:true,orderNumber:'KHF-ORD-NEW',paymentSessionId:'new-session',orderAccessToken:'fixture-token',environment:'sandbox'});}
  if(path==='/api/checkout/retry-order'){retried++;const body=JSON.parse(options.body);if(body.orderNumber!=='KHF-ORD-FIXTURE')return reply({pending:true},202);return reply({success:true,reused:true,orderNumber:'KHF-ORD-FIXTURE',paymentSessionId:'original-session',orderAccessToken:'fixture-token',environment:'sandbox'});}
  if(path==='/api/checkout/verify'){verified++;return reply({success:false,pending:true,status:'NOT_STARTED',canResume:true,amount:1698,currency:'INR'},202);}
  if(path==='/api/shipping/calculate')return reply({success:true,serviceable:true,shippingFee:0,shippingQuote:'fixture'});
  return reply({success:false},401);
};
window.Cashfree=()=>({checkout(options){document.body.dataset.checkoutResult=JSON.stringify({target:options.redirectTarget,session:options.paymentSessionId,created,retried,verified,active:document.getElementById('checkoutModalOverlay')?.classList.contains('active')??true});return new Promise(()=>{});}});
const gateway=window.Cashfree;
window.Cashfree=options=>{sdkStarts++;return gateway(options);};
if(scenario==='fresh'){
  window.khfInitialStock={started:performance.now(),response:fetch('/api/products/inventory')};
}
window.addEventListener('error',e=>{document.body.dataset.fixtureError=String(e.message).slice(0,200)});
</script>`;
const drive = `<script>
window.addEventListener('load',()=>setTimeout(()=>{
  const cartButton=document.getElementById('checkoutBtn');
  if(!cartButton || cartButton.disabled){document.body.dataset.fixtureError='Cart checkout disabled';return;}
  if(scenario==='fresh'){
    window.openCart();
    if(created || retried || sdkStarts!==1 || stockReads!==1 || window.khfInitialStock){
      document.body.dataset.fixtureError='Unexpected cart warmup '+JSON.stringify({created,retried,sdkStarts,stockReads});
      return;
    }
  }
  cartButton.click();
  const fields={chkName:'Fixture Customer',chkPhone:'9000000000',chkEmail:'fixture@example.test',chkAddress:'12 Fixture Road',chkArea:'Fixture Area',chkCity:'Bengaluru',chkState:'Karnataka',chkPincode:'560038'};
  for(const [key,value] of Object.entries(fields))document.getElementById(key).value=value;
  document.getElementById('checkoutForm').requestSubmit(document.getElementById(scenario==='desktop'?'checkoutSubmitBtn':'mobileStickyPayBtn'));
},500));
</script>`;
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path==='/script.js'){res.setHeader('Content-Type','application/javascript');res.end(storefrontJS);return;}
 if(path==='/styles.css'){res.setHeader('Content-Type','text/css');res.end(css);return;}
 if(path.startsWith('/assets/')){res.writeHead(404);res.end();return;}
 const scenario=path.slice(1)||'fresh';
 res.setHeader('Content-Type','text/html; charset=UTF-8');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; font-src 'self' data:; media-src 'self'; frame-src 'none'");
 res.end(html.replace(/<\/body>/i,fixture(scenario)+'<script src="/script.js"></script>'+drive+'</body>'));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=server.address().port;
const chrome=process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
try {
 for(const scenario of ['fresh','resume','desktop']){
   const profile=mkdtempSync(join(tmpdir(),'kmd-checkout-fixture-'));
   const args=['--headless=new','--disable-gpu','--disable-background-networking','--disable-component-update','--no-first-run','--no-default-browser-check','--disable-sync','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'];
   const child=spawn(chrome,args,{windowsHide:true});
   child.stdout.resume();child.stderr.resume();
   const pause=ms=>new Promise(r=>setTimeout(r,ms));
   let socket;
   try {
     const file=join(profile,'DevToolsActivePort');
     for(let attempt=0;attempt<100&&!existsSync(file);attempt++) await pause(250);
     if(!existsSync(file))throw Error('Chrome debug port unavailable');
     const debugPort=readFileSync(file,'utf8').split(/\r?\n/)[0];
     const tabs=await (await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json();
     const page=tabs.find(t=>t.type==='page');
     socket=new WebSocket(page.webSocketDebuggerUrl);
     await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
     let seq=0;
     const pending=new Map();
     socket.addEventListener('message',e=>{const msg=JSON.parse(e.data);if(msg.id&&pending.has(msg.id)){const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);msg.error?reject(Error(msg.error.message)):resolve(msg.result);}});
     const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
     await call('Page.enable');
     await call('Runtime.enable');
     await call('Emulation.setDeviceMetricsOverride',{width:scenario==='desktop'?1440:390,height:scenario==='desktop'?900:844,deviceScaleFactor:1,mobile:scenario!=='desktop'});
     await call('Page.navigate',{url:'http://127.0.0.1:'+port+'/'+scenario});
     let result;
     let error;
     for(let attempt=0;attempt<60;attempt++){
       await pause(500);
       const evalResult=await call('Runtime.evaluate',{expression:'JSON.stringify({result:document.body?.dataset.checkoutResult,error:document.body?.dataset.fixtureError,ready:document.readyState,width:innerWidth})',returnByValue:true});
       try {const data=JSON.parse(evalResult.result.value);error=data.error||error;if(data.result){result=JSON.parse(data.result);break;}}catch{}
     }
     if(!result)throw Error(scenario+' no checkout: '+(error??'no error'));
   // The store requests the modal on both devices. Cashfree controls redirect fallback.
   assert.equal(result.target,'_modal');
   assert.equal(result.session,scenario==='resume'?'original-session':'new-session');
   assert.equal(result.created,scenario==='resume'?0:1);
   assert.equal(result.retried,scenario==='resume'?1:0);
   // A newly started session never calls verify before Cashfree receives it.
   assert.equal(result.verified,scenario==='resume'?1:0);
   console.log(scenario,JSON.stringify(result));
   } finally { if(socket)socket.close(); child.kill(); }
 }
} finally { server.closeAllConnections(); server.close(); }
