import {test,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.js';
import {MemoryRepository} from '../server/repository.js';
import {seedTickets} from '../server/domain.js';
let server,base;
beforeEach(async()=>{
 const app=createApp(new MemoryRepository(seedTickets(new Date())));
 await new Promise(resolve=>{server=app.listen(0,'127.0.0.1',resolve)});
 base='http://127.0.0.1:'+server.address().port+'/api';
});
afterEach(async()=>{await new Promise(resolve=>server.close(resolve));});
async function request(path,{role='supervisor',method='GET',body}={}){
 const res=await fetch(base+path,{method,headers:{'x-demo-role':role,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:res.status,data:res.status===204?null:await res.json()};
}
const draft={title:'Test ticket for workflow',description:'A synthetic operations issue for demonstration only.',department:'IT Operations',priority:'High',assignee:'Kiran Rao'};
test('health, summary and synthetic seed',async()=>{
 const health=await request('/health');assert.equal(health.data.storage,'memory');
 const summary=await request('/summary');assert.equal(summary.data.total,10);assert.equal(summary.data.overdue,2);
 const tickets=await request('/tickets?priority=Critical');assert.equal(tickets.data.length,1);
});
test('searches and department filters combine',async()=>{
 const result=await request('/tickets?department=Quality&search=reconciliation');
 assert.equal(result.status,200);assert.equal(result.data.length,1);
 assert.equal(result.data[0].department,'Quality');
});
test('input validation and invalid role',async()=>{
 const bad=await request('/tickets',{method:'POST',body:{title:'a'}});
 assert.equal(bad.status,400);
 assert.equal((await request('/tickets',{role:'root'})).status,400);
});
test('viewer cannot create, operator cannot edit',async()=>{
 assert.equal((await request('/tickets',{method:'POST',role:'viewer',body:draft})).status,403);
 assert.equal((await request('/tickets/seed-001',{method:'PATCH',role:'operator',body:{version:2,title:'new title'}})).status,403);
});
test('creates, edits and maintains audit trail; stale version prevented',async()=>{
 const created=(await request('/tickets',{method:'POST',body:draft})).data;
 assert.equal(created.status,'Open');assert.equal(created.audit.length,1);
 const edit=await request('/tickets/'+created.id,{method:'PATCH',body:{version:1,priority:'Critical'}});
 assert.equal(edit.status,200);assert.equal(edit.data.priority,'Critical');
 assert.equal(edit.data.audit.length,2);assert.equal(edit.data.version,2);
 assert.equal((await request('/tickets/'+created.id,{method:'PATCH',body:{version:1,title:'stale edit'}})).status,409);
});
test('workflow and deletion enforce allowed states and roles',async()=>{
 let t=(await request('/tickets',{method:'POST',body:draft})).data;
 const step=async(role,status)=>{
  const r=await request('/tickets/'+t.id+'/transition',{role,method:'POST',body:{status,version:t.version}});
  assert.equal(r.status,200);t=r.data;
 };
 assert.equal((await request('/tickets/'+t.id,{method:'DELETE',body:{version:t.version}})).status,409);
 assert.equal((await request('/tickets/'+t.id+'/transition',{method:'POST',role:'operator',body:{status:'Closed',version:t.version}})).status,409);
 await step('operator','In progress');await step('operator','In review');await step('supervisor','Resolved');await step('supervisor','Closed');
 assert.equal(t.audit.length,5);
 assert.equal((await request('/tickets/'+t.id,{method:'DELETE',body:{version:t.version}})).status,204);
 assert.equal((await request('/tickets/'+t.id)).status,404);
});
test('unassigned cannot start work until assigned',async()=>{
 const t=(await request('/tickets',{method:'POST',body:{...draft,assignee:'Unassigned'}})).data;
 const result=await request('/tickets/'+t.id+'/transition',{method:'POST',body:{status:'In progress',version:t.version}});
 assert.equal(result.status,409);assert.match(result.data.error,/Assign an owner/);
});
