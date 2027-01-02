// Durable guided ability preflight/reconciliation; never auto-refund or replay.
import {activeWM,serialFor} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
export function guidedCommitIssue(before,after){
 if(!after.activeWM)return 'Active WasteMaster changed; reopen the ability.';
 if(!after.owned||after.profile!==before.profile)return 'Exact owned ability or linked source changed.';
 if(JSON.stringify(after.targets)!==JSON.stringify(before.targets))return 'Exact target tokens changed; reopen the ability.';
 if(after.cost!==before.cost||after.limit!==before.limit)return 'Source cost or daily limit changed; reopen the ability.';
 if(!Number.isFinite(after.corruption)||after.corruption<0||!Number.isFinite(after.spent)||after.spent<0)return 'Resource values require review.';
 if(after.limit>0&&after.spent>=after.limit)return 'No affinity uses remain.';
 return '';
}
export const unresolvedGuidedReceipts=(receipts,actorUuid=null)=>Object.values(receipts??{}).filter(r=>r&&['committing','needs-reconciliation'].includes(r.state)&&(!actorUuid||r.actor===actorUuid));
const e=x=>foundry.utils.escapeHTML(String(x??''));
export async function reviewGuidedReceipts(){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 const j=game.journal.find(d=>d.getFlag('crichtonis','cometJournalKind')==='wmCampaign');
 const rows=unresolvedGuidedReceipts(j?.getFlag('crichtonis','cometAbilityReceipts'));
 if(!rows.length)return ui.notifications.info('No unresolved guided ability receipts.');
 const choice=await readForm('Guided ability reconciliation','<form><p>Inspect the actual actor, source item, action ledger, daily uses and corruption. This tool never repeats or refunds an effect.</p><label>Receipt<select name="id">'+rows.map(r=>'<option value="'+e(r.id)+'">'+e(r.profile)+' — '+e(r.actor)+' — '+e(r.state)+'</option>').join('')+'</select></label></form>',['id'],'Inspect');
 const r=rows.find(x=>x.id===choice?.id);if(!r)return;
 const actor=await fromUuid(r.actor).catch(()=>null),item=await fromUuid(r.item).catch(()=>null);
 const v=await readForm('Review guided receipt '+r.id,'<form><p>'+e(r.profile)+' · '+e(r.error??r.state)+'</p><p>Actual corruption: '+e(actor?.system?.resources?.corruption??'unavailable')+' · Actual daily use: '+e(item?.system?.affinity?.usesSpent??'unavailable')+'</p><pre>'+e(JSON.stringify({costPlan:r.costPlan,steps:r.steps,targets:r.targets,source:r.source},null,2))+'</pre><label>Manual reconciliation note<textarea name="note"></textarea></label><label><input name="confirm" type="checkbox"> I reviewed actual resources, action and effect. Do not replay or refund automatically.</label></form>',['note','confirm'],'Mark manually reconciled');
 if(!v?.confirm||!v.note?.trim())return;
 return serialFor('ability-receipts:'+j.uuid,async()=>{
  if(!activeWM())throw Error('Active WasteMaster changed.');
  const fresh=j.getFlag('crichtonis','cometAbilityReceipts')??{};
  if(JSON.stringify(fresh[r.id])!==JSON.stringify(r))throw Error('Receipt changed; reopen.');
  await j.setFlag('crichtonis','cometAbilityReceipts',{...fresh,[r.id]:{...r,state:'reconciled',reconciliation:{by:game.user.id,at:Date.now(),note:v.note.trim()}}});
  ui.notifications.info('Guided ability receipt manually reconciled. No extra resource or effect change.');
 });
}
