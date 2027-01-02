// Source-confirmed crafting projects. No generated recipe, success rate or equipment stats.
import {activeWM,serialFor,stockSerial,unresolvedStock} from './comet-integrity.mjs';
import {actorKey,resolveActor} from './comet-token-instances.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
import {readForm} from './comet-form-service.mjs';
import {transferable,amountOf} from './comet-inventory-transactions.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??'')), key='cometWorkbenchProjects';
const rows=j=>j.getFlag('crichtonis',key)??{};
async function save(j,p){await j.setFlag('crichtonis',key,{...rows(j),[p.id]:p})}
export async function newWorkbenchProject(actor,source,plan={},requestId=null){
 if(!activeWM()||!actor||!source)throw Error('Active WM, actual creator and source item required.');
 const j=await CometCampaignService.campaignJournal(),id=requestId??foundry.utils.randomID();
 return serialFor('workbench',async()=>{
  if(rows(j)[id])return rows(j)[id];
  const p={id,actor:actorKey(actor),source:source.uuid??source.name,sourceName:source.name,plan,progress:0,state:'open',history:[],created:Date.now()};await save(j,p);return p;
 });
}
export async function workbenchDialog(actor=null){
 if(!activeWM())return;
 const j=await CometCampaignService.campaignJournal(),projects=Object.values(rows(j)).filter(p=>!actor||p.actor===actorKey(actor));
 const v=await readForm('Crafting / workbench projects','<form><p>Projects track source-confirmed progress, actual materials, and documented outcomes. No automatic creation or advancement.</p><label>Project<select name="id"><option value="new">New source-confirmed project</option>'+projects.map(p=>'<option value="'+e(p.id)+'">'+e(p.sourceName)+' · '+e(p.state)+' · '+p.progress+'</option>').join('')+'</select></label></form>',['id']);
 if(!v)return;
 if(v.id==='new'){
  const a=actor??globalThis.canvas?.tokens?.controlled?.[0]?.actor;if(!a)return ui.notifications.warn('Select the actual creator.');
  const r=await readForm('New workbench project','<form><label>Exact recipe / source Item UUID<input name="source"></label><label>Plan and confirmed tools<textarea name="plan"></textarea></label><label>Documented required successes (blank if source leaves to WM)<input name="target" type="number" min="0" step="1"></label></form>',['source','plan','target']);if(!r?.plan.trim())return;
  const source=await fromUuid(r.source).catch(()=>null);if(!source||source.documentName!=='Item')throw Error('Choose an actual source Item.');
  if(r.target!==''&&(!Number.isSafeInteger(Number(r.target))||Number(r.target)<0))throw Error('Valid source-confirmed successes required.');
  await newWorkbenchProject(a,source,{...r,target:r.target===''?null:Number(r.target)});return workbenchDialog(a);
 }
 const p=rows(j)[v.id],a=await resolveActor(p?.actor);if(!p||!a)return ui.notifications.warn('Project creator is unavailable.');
 const materials=Array.from(a.items??[]).filter(i=>transferable(i,a));
 const f=await readForm(p.sourceName+' — project','<form><p>'+e(JSON.stringify(p.plan))+'</p><p>Recorded successes: '+p.progress+' · '+e(p.state)+'</p><label>Operation<select name="op"><option value="progress">Record actual earned successes</option><option value="consume">Consume confirmed material</option><option value="complete">Record WM-confirmed outcome (no grant)</option><option value="reconcile">Record inspected recovery</option></select></label><label>Actual successes / quantity<input type="number" min="0" step="1" name="amount"></label><label>Owned material<select name="item"><option value="">None</option>'+materials.map(i=>'<option value="'+e(i.id)+'">'+e(i.name)+' × '+i.system.quantity+'</option>').join('')+'</select></label><label>Source, tools, difficulty, result or recovery note<textarea name="reason"></textarea></label><label><input type="checkbox" name="confirm"> Confirm the actual source-supported event</label></form>',['op','amount','item','reason','confirm']);
 if(!f?.confirm||!f.reason.trim())return;
 return stockSerial(async()=>{
  if(f.op!=='reconcile'&&unresolvedStock(a))throw Error('Reconcile outstanding stock receipts first.');
  const current=rows(j)[p.id];if(JSON.stringify(current)!==JSON.stringify(p))throw Error('Project changed; reopen.');
  if(current.state==='needs-reconciliation'&&f.op!=='reconcile'||current.state==='complete')throw Error('Project is closed or awaiting reconciliation.');
  const n=Number(f.amount),receipt={id:foundry.utils.randomID(),op:f.op,reason:f.reason,at:Date.now(),by:game.user.id,state:'prepared'};
  if(f.op==='progress'&&Number.isSafeInteger(n)&&n>=0){current.progress+=n;receipt.amount=n;}
  else if(f.op==='consume'){
   const i=a.items.get(f.item);if(!i)throw Error('Select an actual owned material.');
   if(!transferable(i,a))throw Error('Selected material is not eligible for consumption.');
   const before=amountOf(i);if(!Number.isSafeInteger(n)||n<=0||n>before)throw Error('Actual material quantity unavailable.');
   receipt.item=i.uuid;receipt.before=i.toObject();receipt.amount=n;
   current.history.push(receipt);current.state='needs-reconciliation';await save(j,current);
   try{
    if(n===before)await a.deleteEmbeddedDocuments('Item',[i.id]);else await i.update({'system.quantity':before-n});
    const left=a.items.get(i.id);if((left?amountOf(left):0)!==before-n)throw Error('Material debit not persisted.');
    current.state='open';receipt.state='committed';await save(j,current);return current;
   }catch(err){receipt.error=String(err.message??err);await save(j,current);throw err;}
  }else if(f.op==='complete'){if(current.plan?.target!=null&&Number(current.progress)<Number(current.plan.target))throw Error('Recorded successes have not reached the confirmed target.');current.state='complete';}
  else if(f.op==='reconcile'&&current.state==='needs-reconciliation')current.state='open';
  else throw Error('Invalid source-confirmed operation.');
  receipt.state='committed';current.history.push(receipt);await save(j,current);return current;
 });
}
