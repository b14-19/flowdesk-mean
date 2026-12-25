import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import {DomainError,roles,statuses,priorities,departments,assignees,transitions,makeTicket,updateTicket,transition,summarize,filterTickets} from './domain.js';
export function createApp(repository,{mode='memory',webRoot=path.resolve('dist/flowdesk/browser')}={}){
 const app=express();
 app.disable('x-powered-by');
 app.use(express.json({limit:'16kb'}));
 const api=express.Router();
 api.use((req,res,next)=>{
   const role=req.get('x-demo-role')??'viewer';
   if(!roles.includes(role))return next(new DomainError(400,'Invalid demo role.'));
   req.demoRole=role;next();
 });
 const onlySupervisor=req=>{if(req.demoRole!=='supervisor')throw new DomainError(403,'Supervisor role required.');};
 const requireTicket=async id=>{const ticket=await repository.get(id);if(!ticket)throw new DomainError(404,'Ticket not found.');return ticket;};
 const expected=(req,ticket)=>{
   if(!Number.isInteger(req.body?.version))throw new DomainError(400,'Integer ticket version required.');
   if(req.body.version!==ticket.version)throw new DomainError(409,'Ticket changed. Refresh before retrying.');
   return req.body.version;
 };
 api.get('/health',(_,res)=>res.json({status:'ok',storage:mode,syntheticData:true}));
 api.get('/config',(req,res)=>res.json({roles,statuses,priorities,departments,assignees,transitions,role:req.demoRole,storage:mode}));
 api.get('/summary',async (_,res)=>res.json(summarize(await repository.all())));
 api.get('/tickets',async (req,res)=>res.json(filterTickets(await repository.all(),req.query)));
 api.get('/tickets/:id',async(req,res)=>res.json(await requireTicket(req.params.id)));
 api.post('/tickets',async(req,res)=>{onlySupervisor(req);res.status(201).json(await repository.create(makeTicket(req.body,req.demoRole)));});
 api.patch('/tickets/:id',async(req,res)=>{
   onlySupervisor(req);const t=await requireTicket(req.params.id);const v=expected(req,t);
   const changed=updateTicket(t,req.body,req.demoRole);
   res.json(changed===t?t:await repository.replace(t.id,v,changed));
 });
 api.post('/tickets/:id/transition',async(req,res)=>{
   const t=await requireTicket(req.params.id);const v=expected(req,t);
   res.json(await repository.replace(t.id,v,transition(t,req.body.status,req.demoRole)));
 });
 api.delete('/tickets/:id',async(req,res)=>{
   onlySupervisor(req);const t=await requireTicket(req.params.id);const v=expected(req,t);
   if(t.status!=='Closed')throw new DomainError(409,'Only closed tickets can be deleted.');
   await repository.delete(t.id,v);res.status(204).end();
 });
 api.use((_,res)=>res.status(404).json({error:'Unknown API route.'}));
 app.use('/api',api);
 if(existsSync(webRoot)){
   app.use(express.static(webRoot,{index:false}));app.get('/',(_,res)=>res.sendFile(path.join(webRoot,'index.html')));
 }else app.get('/',(_,res)=>res.type('text').send('FlowDesk API online. Run npm run build to serve the dashboard.'));
 app.use((error,req,res,next)=>{
   if(error instanceof DomainError)return res.status(error.status).json({error:error.message});
   if(error.type==='entity.parse.failed')return res.status(400).json({error:'Invalid JSON.'});
   if(error.type==='entity.too.large')return res.status(413).json({error:'Payload too large.'});
   console.error(error.message);res.status(500).json({error:'Unexpected server error.'});
 });
 return app;
}
