import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

import { writeFileSync } from 'node:fs';
const agent={id:'demo',fullName:'Vijay Kumar',applicationNo:'KHF-2026-009',workingTerritory:'Bengaluru West'};
const summary={daily:4,monthly:47.5,dailyKg:6,monthlyKg:60,online:2150,field:5400,approved:75000,paid:25000,earned:100000,fieldPaise:10000,onlinePaise:7500,code:'a'.repeat(32),rows:[{key:'demo',date:'2026-12-28',channel:'field',value:5400,number:'ORD-2026-000123',amount:75000,grams:7500,stage:'Approved',payment:'PAID',delivery:'DELIVERED'}]};
const api={'/api/sales/me':{success:true,salesperson:agent},'/api/sales/dashboard':{success:true},'/api/sales/partner':{summary,shops:[{id:'a',shopName:'Test Stores',city:'Bengaluru',shopCode:'KHF-112'}],catalog:[{name:'Raw Honey · 250g',sku:'p1-250g',image:'/assets/raw_honey_banner.jpg',pricePaise:21000,minimumQty:2,available:true}],requests:[],collections:[]},'/api/admin/sales-team':{summary,agents:[{...agent,...summary,name:agent.fullName,number:agent.applicationNo,territory:agent.workingTerritory,email:'test@example.com',eligible:true,enabled:true}]}};
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self' data:; frame-src 'none'");
 if(path.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(api[path]||{}));return;}
 const file=['/sales','/sales/login','/admin/sales-team'].includes(path)?'.next/server/app'+path+'.html':path.startsWith('/_next/static/')?'.next'+path.slice(6):path.startsWith('/assets/')||path.startsWith('/festive-season.')?'public'+path:null;
 if(!file||!existsSync(file)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'html':'text/html; charset=utf-8','js':'text/javascript','css':'text/css','jpg':'image/jpeg','woff2':'font/woff2'})[file.split('.').pop()]||'application/octet-stream');
 res.end(readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const port=server.address().port;
const chrome=process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
try {
 for(const scenario of ['portal']){
   const profile=mkdtempSync(join(tmpdir(),'khf-sales-fixture-'));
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
     const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value;
     async function check(name){
       await pause(350);
       const state=await evaluate('({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,text:document.body.innerText.slice(0,72)})');
       console.log(name,state);
       const pic=await call('Page.captureScreenshot',{format:'jpeg',quality:85});
       writeFileSync(join(tmpdir(),'khf-agent-'+name+'.jpg'),Buffer.from(pic.data,'base64'));
       assert(state.scroll<=state.width,'Horizontal overflow on '+name);
     }
     for(const [path,width,label] of [['/sales/login',320,'login'],['/sales',390,'mobile'],['/sales',320,'small'],['/sales',1366,'desktop'],['/admin/sales-team',375,'admin']]){
       await call('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<900});
       await call('Page.navigate',{url:'http://127.0.0.1:'+port+path});
       await pause(1100);
       await check(label);
       if(path==='/admin/sales-team')assert(await evaluate("document.body.innerText.includes('Enable sales access')"));
       if(path==='/sales'){
         assert(await evaluate("!!document.querySelector('#partner')"));
         assert(await evaluate("getComputedStyle(document.querySelector('header a')).whiteSpace==='nowrap'"));
         await evaluate("var sel=document.querySelector('#partner select');sel.value='a';sel.dispatchEvent(new Event('change',{bubbles:true}))");
         await evaluate("var qty=document.querySelector('#partner input[type=number]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(qty,'3'); qty.dispatchEvent(new Event('input',{bubbles:true}));");
         await check(label+'shop');
         assert(await evaluate("document.querySelector('#partner').innerText.includes('630')"));
         for(const name of ['Online','Income','My ID']){
           await evaluate("[...document.querySelectorAll('#partner button')].find(b=>b.innerText.trim()==="+JSON.stringify(name)+").click()");
           await check(label+name);
           if(name==='Online')assert(await evaluate("!!document.querySelector('a[download] img')"));
         }
       }
     }
   } finally { if(socket)socket.close(); child.kill(); }
 }
} finally { server.closeAllConnections(); server.close(); }
