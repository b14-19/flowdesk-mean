import mongoose from 'mongoose';
import {seedTickets,DomainError} from './domain.js';
const copy=value=>structuredClone(value);
export class MemoryRepository {
  constructor(seed=seedTickets()){this.items=new Map(seed.map(t=>[t.id,copy(t)]));}
  async all(){return [...this.items.values()].map(copy);}
  async get(id){return this.items.has(id)?copy(this.items.get(id)):null;}
  async create(ticket){this.items.set(ticket.id,copy(ticket));return copy(ticket);}
  async replace(id,expectedVersion,ticket){
    const current=this.items.get(id);
    if(!current||current.version!==expectedVersion)throw new DomainError(409,'Ticket changed. Refresh before retrying.');
    this.items.set(id,copy(ticket));return copy(ticket);
  }
  async delete(id,expectedVersion){
    const current=this.items.get(id);
    if(!current||current.version!==expectedVersion)throw new DomainError(409,'Ticket changed. Refresh before retrying.');
    this.items.delete(id);
  }
}
const auditSchema=new mongoose.Schema({id:{type:String,required:true},actor:{type:String,required:true},action:{type:String,required:true},at:{type:String,required:true}},{_id:false});
const ticketSchema=new mongoose.Schema({
 id:{type:String,required:true,unique:true},code:{type:String,required:true},title:{type:String,required:true},description:{type:String,required:true},
 department:{type:String,required:true},priority:{type:String,required:true},assignee:{type:String,required:true},status:{type:String,required:true},
 createdAt:{type:String,required:true},updatedAt:{type:String,required:true},dueAt:{type:String,required:true},
 version:{type:Number,required:true},audit:{type:[auditSchema],default:[]}
},{versionKey:false});
function clean(doc){
 if(!doc)return null;
 const obj=typeof doc.toObject==='function'?doc.toObject():doc;
 const {_id,...ticket}=obj;return ticket;
}
export class MongoRepository {
 constructor(model){this.model=model;}
 async all(){return (await this.model.find().lean()).map(clean);}
 async get(id){return clean(await this.model.findOne({id}).lean());}
 async create(ticket){return clean(await this.model.create(ticket));}
 async replace(id,expectedVersion,ticket){
   const saved=await this.model.findOneAndReplace({id,version:expectedVersion},ticket,{returnDocument:'after',runValidators:true});
   if(!saved)throw new DomainError(409,'Ticket changed. Refresh before retrying.');
   return clean(saved);
 }
 async delete(id,expectedVersion){
   const result=await this.model.deleteOne({id,version:expectedVersion});
   if(!result.deletedCount)throw new DomainError(409,'Ticket changed. Refresh before retrying.');
 }
}
export async function makeRepository(uri){
  if(!uri)return {repository:new MemoryRepository(),mode:'memory'};
  const connection=await mongoose.createConnection(uri,{serverSelectionTimeoutMS:5000}).asPromise();
  const model=connection.model('FlowDeskTicket',ticketSchema);
  // Seed on first run only, with an explicit flag stored in the database.
  const firstRun=await connection.collection('flowdesk_settings').updateOne(
    {_id:'seed-v1'},{$setOnInsert:{createdAt:new Date().toISOString()}},{upsert:true});
  if(firstRun.upsertedCount===1){
    await model.insertMany(seedTickets());
  }
  return {repository:new MongoRepository(model),mode:'mongo',close:()=>connection.close()};
}
