import assert from 'node:assert/strict';
import {createApp} from '../server/app.js';
import {MemoryRepository} from '../server/repository.js';
const app=createApp(new MemoryRepository());
const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
try{
 const root='http://127.0.0.1:'+server.address().port;
 const response=await fetch(root+'/');assert.equal(response.status,200);
 const html=await response.text();assert.match(html,/<fd-root>/);
 const scripts=[...html.matchAll(/src="([^"]+\.js)"/g)].map(m=>m[1]);assert.ok(scripts.length>=2);
 for(const script of scripts){const asset=await fetch(root+'/'+script);assert.equal(asset.status,200);assert.match(asset.headers.get('content-type')||'',/javascript/);}
 const health=await fetch(root+'/api/health');assert.equal((await health.json()).storage,'memory');
 const summary=await fetch(root+'/api/summary');assert.equal((await summary.json()).total,10);
 console.log('PASS: compiled Angular shell and '+scripts.length+' JavaScript bundles served, API health and synthetic summary verified');
}finally{await new Promise(resolve=>server.close(resolve));}
