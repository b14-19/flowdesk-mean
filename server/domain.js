import { randomUUID } from 'node:crypto';

export const statuses = ['Open','In progress','In review','Resolved','Closed'];
export const priorities = ['Critical','High','Medium','Low'];
export const departments = ['Facilities','IT Operations','Quality','Logistics'];
export const roles = ['supervisor','operator','viewer'];
export const assignees = ['Unassigned','Asha Mehta','Kiran Rao','Neel Shah','Priya Das'];
const escalationHours = {Critical:4,High:12,Medium:48,Low:96};
export const transitions = {
  supervisor: {
    Open: ['In progress'],
    'In progress': ['Open','In review'],
    'In review': ['In progress','Resolved'],
    Resolved: ['In progress','Closed'],
    Closed: ['Open']
  },
  operator: {
    Open: ['In progress'],
    'In progress': ['In review'],
    'In review': [],
    Resolved: [],
    Closed: []
  },
  viewer: {}
};
export class DomainError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
const text=(value,label,min,max)=>{
  if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)
    throw new DomainError(400,label+' must contain '+min+'–'+max+' characters.');
  return value.trim();
};
const choice=(value,label,options)=>{
  if(!options.includes(value))throw new DomainError(400,'Invalid '+label+'.');
  return value;
};
export function validatedFields(input){
  if(!input || typeof input!=='object'||Array.isArray(input))throw new DomainError(400,'Ticket must be an object.');
  return {
    title:text(input.title,'Title',5,100),
    description:text(input.description,'Description',10,1000),
    department:choice(input.department,'department',departments),
    priority:choice(input.priority,'priority',priorities),
    assignee:choice(input.assignee ?? 'Unassigned','assignee',assignees),
  };
}
export function audit(role,action,at=new Date().toISOString()){
  return {id:randomUUID(),actor:role,action,at};
}
export function makeTicket(input,role,now=new Date(),id=randomUUID()){
  const fields=validatedFields(input);
  const stamp=now.toISOString();
  return {id,code:'FD-'+id.slice(0,6).toUpperCase(),...fields,status:'Open',
    createdAt:stamp,updatedAt:stamp,dueAt:new Date(now.getTime()+escalationHours[fields.priority]*3600000).toISOString(),
    version:1,audit:[audit(role,'Ticket created',stamp)]};
}
export function updateTicket(ticket,input,role,now=new Date()){
  if(role!=='supervisor')throw new DomainError(403,'Only supervisors can edit ticket details.');
  if(ticket.status==='Closed')throw new DomainError(409,'Reopen the ticket before editing.');
  const fields=validatedFields({...ticket,...input});
  const changes=Object.keys(fields).filter(key=>fields[key]!==ticket[key]);
  if(!changes.length)return ticket;
  const stamp=now.toISOString();
  const dueAt=changes.includes('priority')?new Date(new Date(ticket.createdAt).getTime()+escalationHours[fields.priority]*3600000).toISOString():ticket.dueAt;
  return {...ticket,...fields,dueAt,updatedAt:stamp,version:ticket.version+1,audit:[...ticket.audit,audit(role,'Updated '+changes.join(', '),stamp)]};
}
export function transition(ticket,status,role,now=new Date()){
  if(!statuses.includes(status))throw new DomainError(400,'Invalid status.');
  if(role==='viewer')throw new DomainError(403,'Viewer role cannot change workflow.');
  if(!(transitions[role]?.[ticket.status]??[]).includes(status))
    throw new DomainError(409,'Transition '+ticket.status+' → '+status+' is not allowed for this role.');
  if(status==='In progress'&&ticket.assignee==='Unassigned')
    throw new DomainError(409,'Assign an owner before starting work.');
  const at=now.toISOString();
  return {...ticket,status,updatedAt:at,version:ticket.version+1,audit:[...ticket.audit,audit(role,ticket.status+' → '+status,at)]};
}
export function overdue(ticket,now=new Date()){
  return !['Resolved','Closed'].includes(ticket.status) && new Date(ticket.dueAt).getTime()<now.getTime();
}
export function summarize(tickets,now=new Date()){
  return {
    total:tickets.length,
    active:tickets.filter(t=>!['Resolved','Closed'].includes(t.status)).length,
    review:tickets.filter(t=>t.status==='In review').length,
    overdue:tickets.filter(t=>overdue(t,now)).length,
    critical:tickets.filter(t=>t.priority==='Critical'&&!['Resolved','Closed'].includes(t.status)).length,
    byStatus:Object.fromEntries(statuses.map(s=>[s,tickets.filter(t=>t.status===s).length])),
    byDepartment:Object.fromEntries(departments.map(s=>[s,tickets.filter(t=>t.department===s).length]))
  };
}
export function filterTickets(tickets,query){
  const search=typeof query.search==='string'?query.search.trim().toLowerCase():'';
  const status=query.status?choice(query.status,'status',statuses):undefined;
  const priority=query.priority?choice(query.priority,'priority',priorities):undefined;
  const department=query.department?choice(query.department,'department',departments):undefined;
  return tickets.filter(t=>(!status||t.status===status)&&(!priority||t.priority===priority)&&(!department||t.department===department)&&
    (!search||[t.title,t.description,t.code,t.assignee,t.department].some(x=>x.toLowerCase().includes(search))))
    .sort((a,b)=>new Date(b.updatedAt)-new Date(a.updatedAt));
}
export function seedTickets(now=new Date()){
  const examples=[
    ['Loading dock sensor offline','The simulated loading dock temperature sensor stopped sending data. Inspect gateway connection.','Facilities','Critical','Asha Mehta','In progress',7],
    ['Label printer alignment drift','Printed shipment labels show intermittent alignment issues. Perform printer calibration.','Logistics','High','Neel Shah','Open',3],
    ['Stock reconciliation discrepancy','Review simulated count variance between inventory screen and warehouse records.','Quality','High','Priya Das','In review',14],
    ['Operations dashboard access request','Grant dashboard access for a fictional onboarding scenario.','IT Operations','Medium','Kiran Rao','Open',5],
    ['Conveyor maintenance report','Review synthetic weekly conveyor maintenance checklist before closure.','Facilities','Medium','Asha Mehta','In review',18],
    ['Archive completed quality documents','Archive sample quality documentation for the quarter.','Quality','Low','Priya Das','Resolved',36],
    ['Dispatch queue report enhancement','Add a sample filter to the dispatch queue summary.','Logistics','Medium','Neel Shah','In progress',20],
    ['Replace training workstation mouse','Replace a faulty mouse in the fictional training lab.','IT Operations','Low','Unassigned','Open',22],
    ['Backup verification completed','Check integrity of a sample backup and record the result.','IT Operations','Low','Kiran Rao','Closed',72],
    ['Gate checklist template review','Review fictional checklist wording and validate expected fields.','Quality','Medium','Priya Das','Resolved',48],
  ];
  return examples.map(([title,description,department,priority,assignee,status,age],i)=>{
    const created=new Date(now.getTime()-age*3600000);
    const id='seed-'+String(i+1).padStart(3,'0');
    const t=makeTicket({title,description,department,priority,assignee},'supervisor',created,id);
    t.code='FD-'+String(1042+i).padStart(4,'0');
    if(status!=='Open'){
      t.status=status;t.updatedAt=new Date(created.getTime()+3600000).toISOString();
      t.audit.push(audit('supervisor','Imported synthetic workflow state: '+status,t.updatedAt));
      t.version++;
    }
    return t;
  });
}
