// ApplicationV2 event listeners do not await promises. Guard mutations and report failures.
const busy=new WeakSet();
export function sheetAction(app,label,fn){
 return async function guarded(event){
  event?.preventDefault?.();
  const button=event?.currentTarget;
  if(busy.has(app)||button?.disabled)return;
  busy.add(app);
  const disable=button?.tagName==='BUTTON';
  if(disable)button.disabled=true;
  try{return await fn(event);}
  catch(error){console.error('Crichtonis | '+label,error);globalThis.ui?.notifications?.error?.(label+': '+String(error?.message??error));return undefined;}
  finally{busy.delete(app);if(disable)button.disabled=false;}
 };
}
