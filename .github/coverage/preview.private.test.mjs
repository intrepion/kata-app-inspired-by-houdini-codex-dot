import assert from 'node:assert/strict';
import {once} from 'node:events';
import {test,after} from 'node:test';
import {Server} from 'node:http';
import {readFileSync,writeFileSync} from 'node:fs';
test('preview serves the exact UI and assets; HEAD has no body',async t=>{
 const mode=process.env.FLUXGROVE_SERVER;
 delete process.env.PORT;delete process.env.HOST;
 if(mode==='flags')process.argv.push('--port','0','--host','127.0.0.1');
 if(mode==='environment'){process.env.PORT='0';process.env.HOST='127.0.0.1';}
 const listen=Server.prototype.listen;let requested;
 t.mock.method(Server.prototype,'listen',function(port,host,callback){
  requested=[port,host];return listen.call(this,0,host,callback);
 });
 const {server}=await import('../server.mjs');
 try{
   if(!server.listening)await once(server,'listening',{signal:AbortSignal.timeout(3000)});
   assert.deepEqual(requested,[mode==='default'?4177:0,'127.0.0.1']);
   const base='http://127.0.0.1:'+server.address().port;
   const request=(route,init)=>fetch(base+route,{signal:AbortSignal.timeout(3000),...init});
   for(const [route,file,mime] of [['/','index.html','text/html'],['/styles.css','styles.css','text/css'],['/src/app.js','src/app.js','text/javascript']]){
     const r=await request(route);
     assert.equal(r.status,200);assert.ok(r.headers.get('content-type').startsWith(mime));
     assert.deepEqual(Buffer.from(await r.arrayBuffer()),readFileSync(file));
     const h=await request(route,{method:'HEAD'});
     assert.equal(h.status,200);assert.equal(h.headers.get('cache-control'),'no-store');assert.equal((await h.arrayBuffer()).byteLength,0);
   }
   for(const route of ['/.hidden-fixture','/fixture%00','/fixture%5C']){
     const r=await request(route);
     assert.equal(r.status,404);assert.equal(await r.text(),'Not found');
   }
   const license=await request('/LICENSE');
   assert.equal(license.status,200);
   assert.equal(license.headers.get('content-type'),'application/octet-stream');
   assert.match(await license.text(),/MIT License/);
   const missing=await request('/no-such-preview-asset.css');
   assert.equal(missing.status,404);assert.equal(await missing.text(),'Not found');
   const unsupported=await request('/',{method:'POST'});assert.equal(unsupported.status,405);
   assert.equal(unsupported.headers.get('allow'),'GET, HEAD');
 }finally{await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
});
after(()=>writeFileSync('server-hits.json',JSON.stringify(globalThis.__coverage__??{})));
