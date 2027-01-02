// D161 and D167: exact owned item/linked-source suppression and persistent tags.
// No blanket disabling of passive, life-support, movement or other actor functions.
import {activeWM,serialFor} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
export const disruptionCandidates=actor=>Array.from(actor?.items??[]).filter(i=>['augmentation','synapsearm','mountModule','tool','action','weapon'].includes(i.type)&&!i.system?.referenceOnly);
export function disruptionIssue(actor,item,encounter){
 const v=actor?.getFlag?.('crichtonis','cometDisruptedFunction')??actor?.flags?.crichtonis?.cometDisruptedFunction;
 if(!v?.itemId||!encounter||v.encounter!==encounter||!(v.pending||v.active))return '';
 const f=item?.flags?.crichtonis??{};
 return [item?.id,f.sourceItemId,f.progressionSourceItemId,f.hostItemId].includes(v.itemId)?'This exact function is disrupted through the target’s next turn.':'';
}
export const beaconKey=source=>'source_'+encodeURIComponent(String(source)).replace(/\./g,'%2E');
export function normalizeBeaconTags(value){
 const rows={};
 const visit=(v)=>{if(!v||typeof v!=='object')return;if(typeof v.source==='string'&&typeof v.detail==='string'){rows[beaconKey(v.source)]={...v};return;}for(const x of Object.values(v))visit(x);};
 visit(value);return rows;
}
export async function writeBeaconTag(actor,record){
 if(!activeWM())throw Error('Active WasteMaster only.');
 return serialFor('beacon:'+actor.uuid,async()=>{
  const tags=normalizeBeaconTags(actor.getFlag('crichtonis','cometBeaconTags'));
  tags[beaconKey(record.source)]=record;
  await actor.update({'flags.crichtonis.cometBeaconTags':foundry.data.operators.ForcedReplacement.create(tags)});
 });
}
export async function reviewBeaconTags(){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 const ts=Array.from(game.user.targets??[]);const a=ts.length===1?ts[0].actor:undefined;
 if(!a)return ui.notifications.warn('Target exactly one tagged token.');
 const tags=normalizeBeaconTags(a.getFlag('crichtonis','cometBeaconTags')),e=x=>foundry.utils.escapeHTML(String(x??''));
 if(!Object.keys(tags).length)return ui.notifications.info('No recorded tags on this actor.');
 const v=await readForm('Review beacon tags — '+a.name,'<form><p>WasteMaster-only review. Detection and removal must satisfy the recorded source; no automatic detection.</p><label>Tag<select name="key">'+Object.entries(tags).map(([k,t])=>'<option value="'+e(k)+'">'+e(t.detail)+' — '+e(t.source)+(t.removal?' | Removal: '+e(t.removal):'')+'</option>').join('')+'</select></label><label><input name="remove" type="checkbox"> Confirm detection and exact source-supported removal</label></form>',['key','remove']);
 if(!v?.remove||!tags[v.key]||!activeWM())return;
 await serialFor('beacon:'+a.uuid,async()=>{
  const fresh=normalizeBeaconTags(a.getFlag('crichtonis','cometBeaconTags'));
  if(JSON.stringify(fresh[v.key])!==JSON.stringify(tags[v.key]))throw Error('Tag changed; review again.');
  delete fresh[v.key];await a.update({'flags.crichtonis.cometBeaconTags':foundry.data.operators.ForcedReplacement.create(fresh)});
 });
}
