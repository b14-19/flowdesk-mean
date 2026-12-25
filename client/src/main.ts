import { bootstrapApplication } from '@angular/platform-browser';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

type Role = 'supervisor'|'operator'|'viewer';
type Status = 'Open'|'In progress'|'In review'|'Resolved'|'Closed';
type Priority = 'Critical'|'High'|'Medium'|'Low';
interface Audit {id:string;actor:Role;action:string;at:string}
interface Draft {title:string;description:string;department:string;priority:Priority;assignee:string}
interface Ticket extends Draft {id:string;code:string;status:Status;createdAt:string;updatedAt:string;dueAt:string;version:number;audit:Audit[]}
interface Summary {total:number;active:number;review:number;overdue:number;critical:number;byStatus:Record<Status,number>;byDepartment:Record<string,number>}
interface Config {roles:Role[];statuses:Status[];priorities:Priority[];departments:string[];assignees:string[];transitions:Record<Role,Partial<Record<Status,Status[]>>>;storage:string}

@Component({
 selector:'fd-root',
 standalone:true,
 imports:[CommonModule,FormsModule],
 template:`
 <div class="shell">
   <aside class="sidebar">
     <div class="brand"><span class="brand-mark">F<span>↗</span></span><div>FlowDesk<small>OPERATIONS WORKSPACE</small></div></div>
     <div class="side-label">WORKSPACE</div>
     <nav aria-label="Workspace views">
       <button [class.current]="view==='overview'" (click)="setView('overview')"><span>⌘</span> Overview</button>
       <button [class.current]="view==='tickets'" (click)="setView('tickets')"><span>▤</span> Work queue <small>{{summary.active}}</small></button>
       <button [class.current]="view==='review'" (click)="setView('review')"><span>◇</span> Review queue <small>{{summary.review}}</small></button>
     </nav>
     <div class="side-label">DEMO ACCESS</div>
     <label for="role" class="role-label">Switch role</label>
     <select id="role" [(ngModel)]="role" (ngModelChange)="onRoleChange()">
       <option value="supervisor">Supervisor</option><option value="operator">Operator</option><option value="viewer">Viewer</option>
     </select>
     <p class="role-note">{{roleHelp}}</p>
     <div class="side-footer"><span class="status-dot"></span> Synthetic workspace <small>{{config?.storage==='mongo'?'MongoDB storage':'Ephemeral demo storage'}}</small></div>
   </aside>

   <main>
     <header class="topbar"><span class="breadcrumb">Operations <span>/</span> {{view==='overview'?'Overview': view==='review'?'Review queue':'Work queue'}}</span><span class="demo-chip">DEMO • NO REAL DATA</span></header>
     <section class="intro">
       <div><div class="eyebrow">OPERATIONS CONTROL</div><h1>{{view==='review'?'Review queue':view==='tickets'?'Work queue':'Good day, operations team.'}}</h1><p>{{view==='review'?'Review completed work and move tickets through their approved lifecycle.':'Track requests, monitor service deadlines, and move work forward.'}}</p></div>
       <button class="primary" [disabled]="role!=='supervisor'" (click)="openCreate()">＋ New ticket</button>
     </section>
     <div class="notice" role="status" *ngIf="message">{{message}} <button class="ghost" (click)="message=''">Dismiss</button></div>
     <div class="error" role="alert" *ngIf="error">{{error}} <button class="ghost" (click)="error=''">Dismiss</button></div>
     <section class="metric-grid" aria-label="Ticket summary">
       <article class="metric"><span>ACTIVE WORK</span><strong>{{summary.active}}</strong><small>{{summary.total}} total tickets</small><div class="metric-symbol">▤</div></article>
       <article class="metric amber"><span>NEEDS REVIEW</span><strong>{{summary.review}}</strong><small>Awaiting supervisor review</small><div class="metric-symbol">◇</div></article>
       <article class="metric red"><span>OVERDUE</span><strong>{{summary.overdue}}</strong><small>Service target missed</small><div class="metric-symbol">◷</div></article>
       <article class="metric purple"><span>CRITICAL ACTIVE</span><strong>{{summary.critical}}</strong><small>Requires attention</small><div class="metric-symbol">!</div></article>
     </section>
     <section *ngIf="view==='overview'" class="overview-grid">
       <article class="card distribution"><h2>Workflow snapshot</h2><p>Ticket distribution by lifecycle stage</p>
         <div class="stage" *ngFor="let s of config?.statuses"><span>{{s}}</span><div class="meter"><div [class]="statusClass(s)" [style.width.%]="percent(summary.byStatus[s])"></div></div><strong>{{summary.byStatus[s]||0}}</strong></div>
       </article>
       <article class="card distribution"><h2>Department load</h2><p>All requests across the workspace</p>
         <div class="stage" *ngFor="let d of config?.departments"><span>{{d}}</span><div class="meter"><div class="mint" [style.width.%]="percent(summary.byDepartment[d])"></div></div><strong>{{summary.byDepartment[d]||0}}</strong></div>
       </article>
     </section>
     <section class="card queue">
       <div class="queue-top"><div><h2>Operations tickets <span class="count">{{filtered.length}}</span></h2><p>Open a ticket to inspect its details and audit history.</p></div><button class="secondary" (click)="refresh()" [disabled]="loading">↻ Refresh</button></div>
       <div class="filters">
         <label class="search"><span>⌕</span><input aria-label="Search tickets" placeholder="Search ID, title or owner…" [(ngModel)]="search" (ngModelChange)="applyFilters()"></label>
         <select aria-label="Status filter" [(ngModel)]="statusFilter" (ngModelChange)="applyFilters()"><option value="">All statuses</option><option *ngFor="let s of config?.statuses">{{s}}</option></select>
         <select aria-label="Priority filter" [(ngModel)]="priorityFilter" (ngModelChange)="applyFilters()"><option value="">All priorities</option><option *ngFor="let p of config?.priorities">{{p}}</option></select>
         <select aria-label="Department filter" [(ngModel)]="departmentFilter" (ngModelChange)="applyFilters()"><option value="">All departments</option><option *ngFor="let d of config?.departments">{{d}}</option></select>
         <button class="ghost reset" (click)="resetFilters()">Reset</button>
       </div>
       <div class="table-scroll"><table>
         <thead><tr><th>Ticket / title</th><th>Priority</th><th>Status</th><th>Owner</th><th>Service target</th><th>Department</th></tr></thead>
         <tbody>
           <tr *ngFor="let t of filtered" [class.selected]="selected?.id===t.id" (click)="openTicket(t)">
             <td><button class="ticket-title" (click)="$event.stopPropagation();openTicket(t)"><span>{{t.code}}</span>{{t.title}}</button></td>
             <td><span class="pill priority" [ngClass]="t.priority.toLowerCase()"><i></i>{{t.priority}}</span></td>
             <td><span class="pill" [ngClass]="statusClass(t.status)">{{t.status}}</span></td>
             <td><span class="avatar">{{initials(t.assignee)}}</span>{{t.assignee}}</td>
             <td [class.overdue]="isOverdue(t)">{{t.dueAt|date:'MMM d, HH:mm'}}<small *ngIf="isOverdue(t)">Overdue</small></td>
             <td>{{t.department}}</td>
           </tr>
           <tr *ngIf="!filtered.length"><td colspan="6" class="empty">{{loading?'Loading work queue…':'No tickets match your filters.'}}<button class="ghost" *ngIf="!loading" (click)="resetFilters()">Clear filters</button></td></tr>
         </tbody>
       </table></div>
       <footer class="queue-footer"><span>Showing {{filtered.length}} of {{summary.total}} tickets</span><span>Last refreshed {{lastRefresh | date:'HH:mm:ss'}}</span></footer>
     </section>
     <footer class="main-footer">FlowDesk · Independent portfolio demonstration · All tickets and people are fictional</footer>
   </main>

   <div class="scrim" *ngIf="panelOpen" (click)="closePanel()"></div>
   <aside *ngIf="panelOpen" class="detail-panel" aria-label="Ticket details">
     <header class="panel-head"><div><div class="eyebrow">{{creating?'CREATE REQUEST':selected?.code}}</div><h2>{{creating?'New ticket':selected?.title}}</h2></div><button class="icon-btn" aria-label="Close ticket details" (click)="closePanel()">×</button></header>
     <div class="panel-body">
       <div class="error" role="alert" *ngIf="panelError">{{panelError}}</div>
       <form *ngIf="creating||editing" (ngSubmit)="saveTicket()">
         <div class="field"><label for="title">Title</label><input id="title" name="title" [(ngModel)]="draft.title" required minlength="5" maxlength="100" placeholder="Describe the operational issue"></div>
         <div class="field"><label for="description">Description</label><textarea id="description" name="description" [(ngModel)]="draft.description" required minlength="10" maxlength="1000" rows="5" placeholder="Explain the issue and expected action"></textarea></div>
         <div class="form-grid"><div class="field"><label for="department">Department</label><select id="department" name="department" [(ngModel)]="draft.department"><option *ngFor="let d of config?.departments">{{d}}</option></select></div>
         <div class="field"><label for="priority">Priority</label><select id="priority" name="priority" [(ngModel)]="draft.priority"><option *ngFor="let p of config?.priorities">{{p}}</option></select></div></div>
         <div class="field"><label for="assignee">Owner</label><select id="assignee" name="assignee" [(ngModel)]="draft.assignee"><option *ngFor="let a of config?.assignees">{{a}}</option></select></div>
         <div class="panel-actions"><button class="secondary" type="button" (click)="cancelEdit()">Cancel</button><button class="primary" type="submit" [disabled]="saving" >{{saving?'Saving…':creating?'Create ticket':'Save changes'}}</button></div>
       </form>
       <ng-container *ngIf="selected && !editing && !creating">
         <div class="panel-tags"><span class="pill" [ngClass]="statusClass(selected.status)">{{selected.status}}</span><span class="pill priority" [ngClass]="selected.priority.toLowerCase()"><i></i>{{selected.priority}}</span></div>
         <p class="detail-desc">{{selected.description}}</p>
         <div class="detail-grid"><div><small>DEPARTMENT</small><strong>{{selected.department}}</strong></div><div><small>OWNER</small><strong>{{selected.assignee}}</strong></div><div><small>SERVICE TARGET</small><strong [class.overdue]="isOverdue(selected)">{{selected.dueAt|date:'MMM d, HH:mm'}}</strong></div><div><small>CREATED</small><strong>{{selected.createdAt|date:'MMM d, HH:mm'}}</strong></div></div>
         <div class="section-label">WORKFLOW ACTIONS</div><div class="workflow-buttons"><button class="secondary" *ngFor="let s of allowedActions" [disabled]="saving" (click)="move(s)">→ {{s}}</button><span *ngIf="!allowedActions.length" class="muted">No transitions allowed for this role and status.</span></div>
         <div class="section-label">AUDIT TRAIL · {{selected.audit.length}} EVENTS</div>
         <ol class="audit"><li *ngFor="let a of reversedAudit"><div class="timeline-dot"></div><div><strong>{{a.action}}</strong><small>{{a.actor}} · {{a.at|date:'MMM d, HH:mm'}}</small></div></li></ol>
         <div class="panel-actions" *ngIf="role==='supervisor'">
           <button class="secondary" *ngIf="selected.status!=='Closed'" (click)="startEdit()">Edit details</button>
           <button class="danger" *ngIf="selected.status==='Closed'" [disabled]="saving" (click)="confirmDelete()">Delete closed ticket</button>
         </div>
         <div *ngIf="deletePending" class="error">Delete this closed demonstration ticket? <button class="danger" (click)="deleteTicket()">Yes, delete</button><button class="secondary" (click)="deletePending=false">Cancel</button></div>
       </ng-container>
     </div>
   </aside>
 </div>
 `
})
class App implements OnInit{
 role:Role='supervisor';
 view='overview';
 config:Config|null=null;
 summary:Summary={total:0,active:0,review:0,overdue:0,critical:0,byStatus:{'Open':0,'In progress':0,'In review':0,'Resolved':0,'Closed':0},byDepartment:{}};
 tickets:Ticket[]=[];filtered:Ticket[]=[];
 selected:Ticket|null=null;panelOpen=false;creating=false;editing=false;deletePending=false;
 search='';statusFilter='';priorityFilter='';departmentFilter='';
 loading=false;saving=false;message='';error='';panelError='';lastRefresh=new Date();
 draft:Draft={title:'',description:'',department:'Facilities',priority:'Medium',assignee:'Unassigned'};
 ngOnInit(){void this.refresh();}
 get roleHelp(){return {supervisor:'Create, edit, assign and approve requests.',operator:'Start assigned tickets and move them to review.',viewer:'Read-only access for the operations dashboard.'}[this.role];}
 get allowedActions():Status[]{return this.selected?(this.config?.transitions[this.role]?.[this.selected.status]??[]):[];}
 get reversedAudit(){return [...(this.selected?.audit??[])].reverse();}
 async api<T>(path:string,method='GET',body?:unknown):Promise<T>{
  const response=await fetch('/api'+path,{method,headers:{'x-demo-role':this.role,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(response.status===204)return undefined as T;
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'Request failed.');
  return data as T;
 }
 async refresh(){
  this.loading=true;this.error='';
  try{
   const [config,summary,tickets]=await Promise.all([this.api<Config>('/config'),this.api<Summary>('/summary'),this.api<Ticket[]>('/tickets')]);
   this.config=config;this.summary=summary;this.tickets=tickets;this.applyFilters();this.lastRefresh=new Date();
   if(this.selected&&!this.editing){this.selected=this.tickets.find(t=>t.id===this.selected?.id)??null;if(!this.selected&&!this.creating)this.closePanel();}
  }catch(e){this.error=e instanceof Error?e.message:'Unable to load workflow.';}
  finally{this.loading=false;}
 }
 setView(view:string){this.view=view;this.resetFilters();if(view==='review'){this.statusFilter='In review';this.applyFilters();}}
 resetFilters(){this.search='';this.statusFilter='';this.priorityFilter='';this.departmentFilter='';if(this.view==='review')this.statusFilter='In review';this.applyFilters();}
 applyFilters(){
  const q=this.search.trim().toLowerCase();
  this.filtered=this.tickets.filter(t=>(!q||[t.title,t.description,t.code,t.assignee,t.department].some(v=>v.toLowerCase().includes(q)))&&
   (!this.statusFilter||t.status===this.statusFilter)&&(!this.priorityFilter||t.priority===this.priorityFilter)&&(!this.departmentFilter||t.department===this.departmentFilter));
 }
 onRoleChange(){this.closePanel();this.message='Demo role switched to '+this.role+'.';}
 openTicket(t:Ticket){this.selected=t;this.panelOpen=true;this.creating=false;this.editing=false;this.deletePending=false;this.panelError='';}
 openCreate(){
  this.draft={title:'',description:'',department:'Facilities',priority:'Medium',assignee:'Unassigned'};this.creating=true;this.editing=false;this.selected=null;this.panelError='';this.panelOpen=true;
 }
 startEdit(){if(!this.selected)return;const {title,description,department,priority,assignee}=this.selected;this.draft={title,description,department,priority,assignee};this.editing=true;this.panelError='';}
 cancelEdit(){if(this.creating)this.closePanel();else{this.editing=false;this.panelError='';}}
 closePanel(){this.panelOpen=false;this.selected=null;this.creating=false;this.editing=false;this.deletePending=false;this.panelError='';}
 async saveTicket(){
  if(this.saving)return;this.saving=true;this.panelError='';
  try{
   const wasCreating=this.creating;
   const ticket=wasCreating?await this.api<Ticket>('/tickets','POST',this.draft):
     await this.api<Ticket>('/tickets/'+this.selected?.id,'PATCH',{...this.draft,version:this.selected?.version});
   this.openTicket(ticket);this.message=wasCreating?'Ticket created successfully.':'Ticket updated successfully.';await this.refresh();
  }catch(e){this.panelError=e instanceof Error?e.message:'Unable to save ticket.';}
  finally{this.saving=false;}
 }
 async move(status:Status){
  if(!this.selected||this.saving)return;this.saving=true;this.panelError='';
  try{
   this.selected=await this.api<Ticket>('/tickets/'+this.selected.id+'/transition','POST',{status,version:this.selected.version});
   this.message='Ticket moved to '+status+'.';await this.refresh();
  }catch(e){this.panelError=e instanceof Error?e.message:'Unable to move ticket.';}finally{this.saving=false;}
 }
 confirmDelete(){this.deletePending=true;}
 async deleteTicket(){
  if(!this.selected||this.saving)return;this.saving=true;this.panelError='';
  try{await this.api('/tickets/'+this.selected.id,'DELETE',{version:this.selected.version});this.closePanel();this.message='Closed ticket deleted.';await this.refresh();}
  catch(e){this.panelError=e instanceof Error?e.message:'Unable to delete ticket.';}finally{this.saving=false;}
 }
 percent(value:number|undefined){return this.summary.total?((value||0)/this.summary.total)*100:0;}
 initials(name:string){return name==='Unassigned'?'–':name.split(' ').map(n=>n.charAt(0)).join('').slice(0,2);}
 statusClass(status:string){return status.toLowerCase().replace(/\s+/g,'-');}
 isOverdue(t:Ticket){return !['Resolved','Closed'].includes(t.status)&&Date.parse(t.dueAt)<Date.now();}
}
bootstrapApplication(App).catch(error=>console.error(error));
