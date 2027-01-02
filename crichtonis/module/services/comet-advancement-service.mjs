import {itemDenied,stockSerial,activeWM,unresolvedStock} from './comet-integrity.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
const ATTR=['mind','power','resistance','precision','tact'];
const clone=v=>structuredClone(v);
const stable=v=>JSON.stringify(v,(_k,val)=>val&&typeof val==='object'&&!Array.isArray(val)?Object.fromEntries(Object.keys(val).sort().map(k=>[k,val[k]])):val);
const equal=(a,b)=>stable(a)===stable(b);
const norm=s=>String(s??'').trim().toLowerCase();
const e=v=>foundry.utils.escapeHTML(String(v??''));
const raw=a=>a.toObject?.()??a;
const pending=i=>itemDenied(i)||i.system?.referenceOnly;
function clean(doc){const d=clone(raw(doc));delete d._stats;delete d.sort;return d}
function readPath(o,path){return path.split('.').reduce((v,k)=>v?.[k],o)}
const editablePaths=['system.skills','system.resources.dynamicPower','system.resources.corruption','system.creation.freeStatPoints',...ATTR.flatMap(k=>['system.attributes.'+k,'system.creation.finalAttributes.'+k]),...['head','torso','leftArm','rightArm','leftLeg','rightLeg','leftHand','rightHand','leftFoot','rightFoot'].flatMap(k=>['hp','max','wounded'].map(f=>'system.limbs.'+k+'.'+f))];
export function snapshot(actor){
 const source=raw(actor);return {fields:Object.fromEntries(editablePaths.map(k=>[k,clone(readPath(source,k))])),items:Object.fromEntries(Array.from(actor.items??[]).map(i=>[i.id,clean(i)]))};
}
export function diffSnapshots(before,after){
 const fields={},items={};
 for(const k of editablePaths)if(!equal(before.fields[k],after.fields[k]))fields[k]={before:before.fields[k],after:after.fields[k]};
 for(const k of new Set([...Object.keys(before.items),...Object.keys(after.items)]))if(!equal(before.items[k],after.items[k]))items[k]={before:before.items[k]??null,after:after.items[k]??null};
 return {fields,items};
}
export function conflicts(snapshot,delta,direction='after'){
 return [...Object.entries(delta.fields).filter(([k,v])=>!equal(snapshot.fields[k],v[direction])).map(([k])=>k),...Object.entries(delta.items).filter(([k,v])=>!equal(snapshot.items[k]??null,v[direction])).map(([k])=>'Item '+k)];
}
function activeGM(){CometCampaignService.requireGM();if(!activeWM())throw Error('Only the designated active WasteMaster may commit advancement.')}
const requireReason=v=>{if(!String(v.reason??'').trim()||!String(v.source??'').trim()||!v.confirmed)throw Error('A source, reason and WM prerequisite confirmation are required.');};
export function planFieldChange(actor,v){
 requireReason(v);
 const s=raw(actor).system??{},updates={},summary=[];
 if(!s.creation?.finalized)throw Error('Finalize creation before post-creation advancement.');
 if(v.mode==='attribute'){
  const k=v.attribute,n=Number(v.value),old=Number(s.creation?.finalAttributes?.[k]),current=Number(s.attributes?.[k]);
  if(!ATTR.includes(k)||v.value===''||!Number.isInteger(n)||n<0||!Number.isFinite(old)||!Number.isFinite(current)||n===old)throw Error('Choose an actual base attribute change.');
  const lock=Number(s.creation?.attributeLocks?.[k]??-1),cap=Number(s.creation?.attributeCaps?.[k]??-1);
  if(lock>=0&&n!==lock)throw Error('Origin locks this attribute. Review origin separately.');
  if(cap>=0&&n>cap)throw Error('Origin cap prevents this value. Review origin separately.');
  updates['system.creation.finalAttributes.'+k]=n;updates['system.attributes.'+k]=Math.max(0,current+n-old);summary.push(k+': '+old+' → '+n);
 }else if(v.mode==='skill'||v.mode==='retrain'){
  const skills=clone(s.skills??[]);
  const locate=name=>skills.findIndex(x=>norm(x.name)===norm(name));
  const name=String(v.skill??'').trim(),n=Number(v.value),idx=locate(name),old=idx<0?0:Number(skills[idx].rank);
  if(!name||v.value===''||!Number.isInteger(n)||n<0||n>3||n===old||!ATTR.includes(v.skillAttribute))throw Error('Rank must be an actual change between zero and three.');
  if(v.mode==='skill'&&n<old)throw Error('Use WM retraining/correction for a reduction.');
  if(idx>=0&&skills[idx].attribute!==v.skillAttribute)throw Error('Changing the linked attribute is not a rank award. Review separately.');
  if(v.mode==='retrain'){
   const from=locate(v.fromSkill),fromRank=Number(v.fromRank);
   if(from<0||from===idx||v.fromRank===''||!Number.isInteger(fromRank)||fromRank<0||fromRank>=Number(skills[from].rank)||n<=old)throw Error('Choose distinct existing source skill and a lower source rank, and a higher destination rank.');
   // D195: WM explicitly selects both final ranks; no invented automatic exchange rate.
   summary.push(skills[from].name+': '+skills[from].rank+' → '+fromRank);skills[from].rank=fromRank;
  }
  if(idx>=0)skills[idx].rank=n;else skills.push({name,attribute:v.skillAttribute,rank:n});
  summary.push(name+': '+old+' → '+n);updates['system.skills']=skills;
 }else throw Error('Unsupported field change.');
 return {updates,summary:summary.join('; ')};
}
export function validateSuccessor(item,source,current,next){
 if(!source||pending(item)||pending(source)||item.type!==source.type||next!==current+1)throw Error('An active canonical next-tier item is required; no skipped tiers or synthetic successors.');
 return true;
}
const locked=new Set();
async function saveTx(j,record){await j.setFlag('crichtonis','cometAdvancementTransactions',{...(j.getFlag('crichtonis','cometAdvancementTransactions')??{}),[record.id]:record})}
async function restore(actor,delta,direction){
 const opposite=direction==='before'?'after':'before';
 const mismatch=conflicts(snapshot(actor),delta,opposite);if(mismatch.length)throw Error('Cannot safely reverse a changed record: '+mismatch.join(', '));
 const update={};for(const [k,v] of Object.entries(delta.fields))update[k]=v[direction];
 if(Object.keys(update).length)await actor.update(update,{cometAdvancement:true});
 const remove=[],create=[],replace=[];
 for(const [id,patch] of Object.entries(delta.items)){
  const target=patch[direction],present=patch[opposite];if(!target&&present)remove.push(id);else if(target&&!present)create.push(target);else if(target&&present)replace.push({...target,_id:id});
 }
 if(remove.length)await actor.deleteEmbeddedDocuments('Item',remove,{cometAdvancement:true});
 if(replace.length) await actor.updateEmbeddedDocuments('Item',replace,{diff:false,recursive:false,cometAdvancement:true});
 if(create.length)await actor.createEmbeddedDocuments('Item',create,{keepId:true,cometAdvancement:true});
 // No whole actor replacement or health/time/currency rollback.
}
export class CometAdvancementService{
 static async commit(actor,meta,operation){
  activeGM();requireReason(meta);
  const npcMaturity=actor?.type==='npc'&&meta.mode==='tier'&&actor.items?.get(meta.itemId)?.type==='toilerAffinity'&&actor.items.get(meta.itemId).system?.affinity?.currentTier===0;
  if(!npcMaturity&&(actor?.type!=='character'||!actor.system?.creation?.finalized))throw Error('Select a finalized player character or an immature NPC affinity.');
  const key=actor.uuid;if(locked.has(key))throw Error('Advancement is already running.');locked.add(key);
  try{
   return await stockSerial(async()=>{
   if(unresolvedStock(actor))throw Error('Reconcile unresolved stock or advancement before proceeding.');
   const journal=await CometCampaignService.campaignJournal(),before=snapshot(actor);
   const record={id:foundry.utils.randomID(),actor:key,name:actor.name,mode:meta.mode,summary:meta.summary,source:meta.source,reason:meta.reason,at:Date.now(),by:game.user.id,state:'prepared',before};
   await saveTx(journal,record);
   try{
    const result=await operation();
    const delta=diffSnapshots(before,snapshot(actor));
    record.delta=delta;delete record.before;
    // Do not absorb unrelated concurrent changes into an undo receipt.
    if(meta.expectedPaths&&Object.keys(delta.fields).some(k=>!meta.expectedPaths.includes(k)))throw Error('Unexpected actor field changed; reconcile manually.');
    if(meta.mode==='skill'||meta.mode==='attribute'||meta.mode==='retrain'){
      if(Object.keys(delta.items).length)throw Error('An independent item changed during this transaction; reconcile manually.');
    }
    if(meta.mode==='tier'&&Object.entries(delta.items).some(([id,d])=>id!==meta.itemId&&![d.before,d.after].filter(Boolean).every(i=>[i.flags?.crichtonis?.progressionSourceItemId,i.flags?.crichtonis?.affinityItemId].includes(meta.itemId))))throw Error('Unexpected independent item change during tier advancement; reconcile manually.');
    if(meta.mode==='feat'&&Object.values(delta.items).some(d=>d.before||d.after?.flags?.crichtonis?.cometAdvancementSource!==meta.itemSource))throw Error('Unexpected independent item change; reconcile manually.');
    if(!Object.keys(delta.fields).length&&!Object.keys(delta.items).length){record.state='no-change';await saveTx(journal,record);return null;}
    record.state='committed';await saveTx(journal,record);
    try{if(!npcMaturity)await CometCampaignService.logAdvancement(actor,'D78/D194/D195 — '+record.summary+' | '+record.source+' | '+record.reason+' | receipt '+record.id);}catch(err){record.historyPending=true;await saveTx(journal,record);}
    return result??record;
   }catch(err){
    // Keep a recovery receipt, even if a multi-document hook interrupted the operation.
    record.delta=diffSnapshots(before,snapshot(actor));delete record.before;record.state='needs-reconciliation';record.error=String(err.message??err);await saveTx(journal,record);throw err;
   }
   });
  }finally{locked.delete(key);}
 }
 static async reverse(actor,id,reason){
  activeGM();if(!String(reason??'').trim())throw Error('Provide a reason for correcting this advancement.');
  if(locked.has(actor.uuid))throw Error('An advancement is already running.');locked.add(actor.uuid);
  try{
   return await stockSerial(async()=>{
   if(unresolvedStock(actor))throw Error('Reconcile unresolved stock or advancement before reversing.');
   const journal=await CometCampaignService.campaignJournal(),record=journal.getFlag('crichtonis','cometAdvancementTransactions')?.[id];
   if(record?.actor!==actor.uuid||record.state!=='committed'||!record.delta)throw Error('Select an uncorrected committed receipt for this character.');
   const mismatch=conflicts(snapshot(actor),record.delta);if(mismatch.length)throw Error('Later changes prevent safe automatic reversal: '+mismatch.join(', '));
   record.state='reversing';await saveTx(journal,record);
   try{await restore(actor,record.delta,'before');const remaining=conflicts(snapshot(actor),record.delta,'before');if(remaining.length)throw Error('Restored record differs: '+remaining.join(', '));record.state='reversed';record.reversal={reason,by:game.user.id,at:Date.now()};await saveTx(journal,record);}catch(err){record.state='needs-reconciliation';record.error=String(err.message??err);await saveTx(journal,record);throw err;}
   try{if(actor.type==='character')await CometCampaignService.logAdvancement(actor,'Correction of '+record.id+' — '+record.summary+' | '+reason);}catch(err){record.historyPending=true;await saveTx(journal,record);}
   return record;
   });
  }finally{locked.delete(actor.uuid);}
 }
 static async progression(actor,itemId,targetTier=null){
  activeGM();const item=actor.items.get(itemId);if(!item||pending(item))return ui.notifications.warn('Select an active owned source feature.');
  if(item.type==='psypower'&&/psychshow/i.test(actor.system?.occupation??''))return ui.notifications.warn('Use the approved Psychshow amplifier-threshold workflow for this character; no generic advancement.');
  let plan=await actor.previewCometProgression(itemId,targetTier);
  if(!plan.source){const v=await readForm('Choose exact upgrade branch','<form><label>Successor<select name="successor">'+plan.matches.map(d=>'<option value="'+e(d.id)+'">'+e(d.name)+'</option>').join('')+'</select></label></form>',['successor']);if(!v?.successor)return null;plan=await actor.previewCometProgression(itemId,targetTier,v.successor);}
  validateSuccessor(item,plan.source,plan.current,plan.next);
  const prereq=plan.source.system?.prerequisites??plan.source.system?.requirements??plan.source.system?.progression?.advancementNotes??'WM-directed chain advancement';
  const maturity=item.type==='toilerAffinity'&&plan.current===0;
  if(maturity&&actor.type!=='npc')throw Error('Only NPCs may use maturity advancement; reconcile legacy player records with the WasteMaster.');
  const v=await readForm((maturity?'Confirm maturity — ':'Approve next tier — ')+item.name,'<form><p>'+e(item.name)+' → '+e(plan.source.name)+' (verified same chain and adjacent tier)</p><p>Prerequisites: '+e(typeof prereq==='string'?prereq:JSON.stringify(prereq))+'</p><p>Verify source-defined growth, physical eligibility, prior tier, and any dependencies. This changes the owned source, not creation or independent acquisitions.</p><label><input name="confirmed" type="checkbox"> '+(maturity?'Confirm maturity; growth is automatic and requires no expenditure':'Confirm prerequisites, WM award and applicable expenditure')+'</label><label>Source/award reference<input name="source" value="'+e(plan.source.uuid)+'"></label><label>Reason<textarea name="reason"></textarea></label></form>',['confirmed','source','reason']);
  if(!v)return null;requireReason(v);
  return this.commit(actor,{...v,mode:'tier',itemId,summary:item.name+' → '+plan.source.name},async()=>{
   const fresh=await actor.previewCometProgression(itemId,plan.next,plan.source.id);if(fresh.source?.uuid!==plan.source.uuid||fresh.current!==plan.current)throw Error('The source changed during preview.');
   return item.type==='toilerAffinity'?actor.advanceToilerAffinity(itemId,{targetTier:plan.next,successorId:plan.source.id,cometTransaction:true}):actor.advanceProgressionItem(itemId,{targetTier:plan.next,successorId:plan.source.id,cometTransaction:true});
  });
 }
 static async dialog(actor=globalThis.canvas?.tokens?.controlled?.[0]?.actor){
  activeGM();if(actor?.type!=='character'||!actor.system?.creation?.finalized)return ui.notifications.warn('Select a finalized player character.');
  const journal=await CometCampaignService.campaignJournal();
  const prior=Object.values(journal.getFlag('crichtonis','cometAdvancementTransactions')??{}).filter(r=>r.actor===actor.uuid&&r.state==='committed');
  const items=Array.from(actor.items??[]).filter(i=>!pending(i)&&['mutation','augmentation','psypower','toilerAffinity'].includes(i.type)&&!i.flags?.crichtonis?.progressionLinkedItem);
  const first=await readForm('Character advancement — '+actor.name,'<form><p>WM awards only; no XP system. Retraining is a WM-selected change, never a wizard rerun.</p><label>Operation<select name="mode"><option value="skill">Award skill rank</option><option value="attribute">Change base attribute</option><option value="retrain">Retrain skill ranks</option><option value="tier">Advance owned tier</option><option value="feat">Grant source feat</option><option value="reverse">Reverse recorded change</option><option value="note">Record manual advancement</option></select></label></form>',['mode']);if(!first)return;
  if(first.mode==='tier'){
   const v=await readForm('Choose progression source','<form><select name="item">'+items.map(i=>'<option value="'+e(i.id)+'">'+e(i.name)+'</option>').join('')+'</select></form>',['item']);if(v?.item)return this.progression(actor,v.item);return;
  }
  if(first.mode==='reverse'){
   const v=await readForm('Reverse advancement','<form><p>Only exact unchanged receipt fields and source items are reversed. Later edits block automatic reversal.</p><label>Receipt<select name="id">'+prior.map(r=>'<option value="'+e(r.id)+'">'+e(r.summary)+'</option>').join('')+'</select></label><label>Reason<textarea name="reason"></textarea></label></form>',['id','reason']);if(v?.id&&v.reason.trim()&&await confirmCricDialog({title:'Confirm reversal',content:'<p>Restore the precise recorded fields and items only, preserving unrelated acquisitions and injuries.</p>'}))return this.reverse(actor,v.id,v.reason);return;
  }
  if(first.mode==='note'){
   const v=await readForm('Record actual advancement','<form><label>Actual WM-approved change and source<textarea name="reason"></textarea></label></form>',['reason']);if(v?.reason.trim())return CometCampaignService.logAdvancement(actor,v.reason);return;
  }
  const common='<label><input name="confirmed" type="checkbox"> Confirm award, prerequisites, source restrictions and any separately recorded expenses</label><label>Canon/award reference<input name="source"></label><label>Reason<textarea name="reason"></textarea></label>';
  if(first.mode==='feat'){
   const pack=game.packs.get('crichtonis.crichtonis-feats');if(!pack)return ui.notifications.warn('Base feat compendium unavailable.');
   const list=(await pack.getDocuments()).filter(i=>i.type==='feat'&&!pending(i)&&!actor.items.some(x=>x.type==='feat'&&norm(x.name)===norm(i.name)));
   const v=await readForm('Grant canonical feat','<form><label>Feat<select name="item">'+list.map(i=>'<option value="'+e(i.id)+'">'+e(i.name)+' — '+e(i.system.prerequisites??'')+'</option>').join('')+'</select></label>'+common+'</form>',['item','confirmed','source','reason']);if(!v)return;
   const item=list.find(i=>i.id===v.item);if(!item)return;requireReason(v);
   if(!await confirmCricDialog({title:'Verify specific prerequisites',content:'<p>'+e(item.name)+' — '+e(item.system.prerequisites??'No explicit prerequisites listed')+'. Confirm all origin/feature requirements are met; no duplicate grant.</p>'}))return;
   return this.commit(actor,{...v,mode:'feat',itemSource:item.uuid,summary:'Grant '+item.name,source:v.source+' | '+item.uuid},async()=>{if(actor.items.some(x=>x.type==='feat'&&norm(x.name)===norm(item.name)))throw Error('Feat already owned.');const data=item.toObject();delete data._id;data.flags={...data.flags,crichtonis:{...data.flags?.crichtonis,cometAdvancementSource:item.uuid}};return actor.createEmbeddedDocuments('Item',[data],{cometAdvancement:true});});
  }
  const attrs=ATTR.map(a=>'<option>'+a+'</option>').join('');
  const form=first.mode==='attribute'?'<label>Base attribute<select name="attribute">'+attrs+'</select></label>':'<label>Existing or specific new skill<input name="skill" list="comet-skills"><datalist id="comet-skills">'+Array.from(actor.system.skills??[]).map(s=>'<option value="'+e(s.name)+'"></option>').join('')+'</datalist></label><label>Linked attribute<select name="skillAttribute">'+attrs+'</select></label>'+(first.mode==='retrain'?'<label>Existing skill to reduce<select name="fromSkill">'+Array.from(actor.system.skills??[]).filter(s=>s.rank>0).map(s=>'<option>'+e(s.name)+'</option>').join('')+'</select></label><label>Confirmed new source rank<input name="fromRank" type="number" min="0" max="3"></label>':'');
  const fields=first.mode==='attribute'?['attribute']:['skill','skillAttribute',...(first.mode==='retrain'?['fromSkill','fromRank']:[])];
  const v=await readForm('Preview '+first.mode,'<form>'+form+'<label>Confirmed new value<input type="number" name="value" min="0"></label>'+common+'</form>',[...fields,'value','confirmed','source','reason']);if(!v)return;
  v.mode=first.mode;const plan=planFieldChange(actor,v);
  if(!await confirmCricDialog({title:'Commit confirmed advancement',content:'<p>'+e(plan.summary)+'</p><p>'+e(v.reason)+'</p>'}))return;
  return this.commit(actor,{...v,summary:plan.summary,expectedPaths:Object.keys(plan.updates)},async()=>{const fresh=planFieldChange(actor,v);if(fresh.summary!==plan.summary)throw Error('Character changed during preview.');return actor.update(fresh.updates,{cometAdvancement:true});});
 }
}
