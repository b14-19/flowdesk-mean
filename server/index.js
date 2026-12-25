import { createApp } from './app.js';
import { makeRepository } from './repository.js';
try{
 const {repository,mode,close}=await makeRepository(process.env.MONGODB_URI);
 const port=Number(process.env.PORT||3000);
 const app=createApp(repository,{mode});
 const server=app.listen(port,'127.0.0.1',()=>console.log('FlowDesk http://localhost:'+port+' ('+mode+')'));
 const shutdown=()=>server.close(async()=>{await close?.();process.exit(0);});
 process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
}catch(error){
 console.error('FlowDesk could not start: '+error.message);process.exitCode=1;
}
