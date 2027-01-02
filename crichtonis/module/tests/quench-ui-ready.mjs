import {QuenchBlockedError} from './quench-guard.mjs';
// Quench's reporter requires the results application DOM, even for console calls.
export async function ensureQuenchResultsUI(quench,{timeout=8000,delay=()=>new Promise(r=>setTimeout(r,50)),now=()=>Date.now()}={}){
 const app=quench?.app;
 if(!app||typeof app.render!=='function')throw new QuenchBlockedError('Open the Quench results window from the Quench module. This installed version exposes no compatible results application.','DEPENDENCY');
 const ready=()=>{const el=app.element?.querySelector?app.element:app.element?.[0];return !!(app.rendered&&el?.isConnected&&el.querySelector('#quench-run'));};
 try{
   if(!ready()){
     await app.render({force:true});
     const end=now()+timeout;
     while(!ready()&&now()<end)await delay();
   }
   if(!ready())throw Error('Results window was not rendered or its Run control was missing.');
 }catch(err){throw new QuenchBlockedError('Quench results window is not ready: '+String(err.message??err)+' Open it manually and keep it open throughout the test.','DEPENDENCY');}
 return app;
}
