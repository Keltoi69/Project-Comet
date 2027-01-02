// Track document-provisioning promises so fixture teardown can await the real work,
// rather than racing Foundry's non-awaited document hooks.
const pending=new Map();
export function trackProvisioning(uuid,work){
 const bucket=pending.get(uuid)??new Set();
 pending.set(uuid,bucket);
 const task=Promise.resolve().then(work);
 bucket.add(task);
 task.finally(()=>{bucket.delete(task);if(!bucket.size&&pending.get(uuid)===bucket)pending.delete(uuid);}).catch(()=>{});
 return task;
}
export async function waitForProvisioning(uuid,{timeoutMs=15000}={}){
 const deadline=Date.now()+timeoutMs;
 while(pending.get(uuid)?.size){
  const remaining=deadline-Date.now();
  if(remaining<=0)throw Error('Provisioning did not settle for '+uuid);
  let timer;
  try{await Promise.race([Promise.allSettled([...pending.get(uuid)]),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Provisioning did not settle for '+uuid)),remaining);})]);}
  finally{clearTimeout(timer);}
 }
}
