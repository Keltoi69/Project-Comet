import {activeWM,serialFor} from './comet-integrity.mjs';
import {changeTracker,CometCampaignService} from './comet-campaign-service.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
const modulePattern=/^crichtonis-(lights-in-the-deep|pit-of-perdition)$/;
const slug=/^[a-z0-9-]{1,80}$/;
const e=s=>foundry.utils.escapeHTML(String(s??''));
export function validateAdventureClocks(payload){
 if(payload?.version!==1||!modulePattern.test(payload.module)||!Array.isArray(payload.presets)||!payload.presets.length||payload.presets.length>20)throw Error('Invalid adventure clock source.');
 const ids=new Set();
 for(const p of payload.presets){
  if(!slug.test(p.id)||ids.has(p.id)||!p.name?.trim()||!['clock','heat'].includes(p.kind)||typeof p.source!=='string'||!p.source.startsWith('Compendium.'+payload.module+'.')||!Number.isSafeInteger(p.initial)||p.initial<0||p.maximum!==null&&(!Number.isSafeInteger(p.maximum)||p.maximum<1||p.maximum>100||p.initial>p.maximum)||p.kind==='heat'&&p.maximum!==5||!Array.isArray(p.stages)||![p.start,p.advance,p.full].every(v=>typeof v==='string'&&v.trim()))throw Error('Invalid source clock preset.');
  if(p.stages.some(s=>!Number.isSafeInteger(s.mark)||s.mark<0||p.maximum===null||s.mark>p.maximum||typeof s.text!=='string'||!s.text.trim()))throw Error('Invalid printed clock stage.');
  ids.add(p.id);
 }
 return payload;
}
export function clockKey(module,p){return module+':'+p.id;}
export function updateAdventureClock(state,payload,presetId,{segments,value,reason,worldTime,userId}){
 validateAdventureClocks(payload);
 const p=payload.presets.find(c=>c.id===presetId);if(!p)throw Error('Select a source clock.');
 const key=clockKey(payload.module,p),id=p.kind+':'+key,old=state[id];
 const maximum=p.maximum??old?.max??segments;
 if(!Number.isSafeInteger(maximum)||maximum<1||maximum>100||p.maximum!==null&&segments!==p.maximum||old&&segments!==old.max||!Number.isSafeInteger(value)||value<0||value>maximum||!reason?.trim())throw Error('Confirm valid segments, value and a reason. Existing capacity is retained.');
 const next=changeTracker(state,{kind:p.kind,key,max:maximum,value,reason});
 next[id]={...next[id],displayName:p.name,adventure:payload.module,source:p.source,presetId:p.id,sourceMaximum:p.maximum};
 next[id].history.at(-1).worldTime=worldTime;next[id].history.at(-1).by=userId;
 return next;
}
export async function adventureClockDialog(scene=globalThis.canvas?.scene){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 const uuid=scene?.getFlag('crichtonis','cometClockSource');
 if(!uuid)return ui.notifications.warn('Open a source-linked adventure staging scene first.');
 const run=await fromUuid(uuid).catch(()=>null);const payload=validateAdventureClocks(run?.getFlag('crichtonis','cometAdventureClocks'));
 const choose=await readForm('Adventure pressure clocks','<form><p>Source-linked campaign bookkeeping. No automatic clock escalation or story consequences.</p><label>Clock<select name="id">'+payload.presets.map(p=>'<option value="'+e(p.id)+'">'+e(p.name)+'</option>').join('')+'</select></label></form>',['id'],'Review clock');
 if(!choose)return;const p=payload.presets.find(x=>x.id===choose.id);if(!p)return;
 const key=p.kind+':'+clockKey(payload.module,p);
 const previous=game.journal.find(j=>j.getFlag('crichtonis','cometJournalKind')==='wmCampaign');
 const old=previous?.getFlag('crichtonis','cometTrackers')?.[key],max=p.maximum??old?.max;
 const v=await readForm(p.name,'<form><p><strong>Starts:</strong> '+e(p.start)+'</p><p><strong>Advance:</strong> '+e(p.advance)+'</p><p><strong>At full:</strong> '+e(p.full)+'</p><ul>'+p.stages.map(s=>'<li>'+e(s.mark)+': '+e(s.text)+(s.response?' — '+e(s.response):'')+'</li>').join('')+'</ul><label>Segments '+(max?'(retained source or campaign capacity)':'(not printed; WM must choose)')+'<input name="segments" type="number" min="1" max="100" value="'+e(max??'')+'" '+(max?'readonly':'')+'></label><label>Confirmed value (printed initial '+p.initial+')<input name="value" type="number" min="0" value="'+e(old?.value??p.initial)+'"></label><label>Reason / action taken<textarea name="reason"></textarea></label></form>',['segments','value','reason'],'Preview change');
 if(!v||v.segments===''||v.value==='')return;
 const opts={segments:Number(v.segments),value:Number(v.value),reason:v.reason,worldTime:game.time.worldTime,userId:game.user.id};
 if(!await confirmCricDialog({title:'Confirm adventure clock',content:'<p>'+e(p.name)+': '+e(opts.value)+'/'+e(opts.segments)+'. No automatic consequences.</p>'}))return;
 return serialFor('campaign-trackers',async()=>{
  if(!activeWM()||globalThis.canvas?.scene?.uuid!==scene.uuid)throw Error('Scene or active WasteMaster changed; reopen.');
  const j=await CometCampaignService.campaignJournal(),state=j.getFlag('crichtonis','cometTrackers')??{};
  if(JSON.stringify(state[key]??null)!==JSON.stringify(old??null))throw Error('Clock changed; reopen before editing.');
  const next=updateAdventureClock(state,payload,p.id,opts);await j.setFlag('crichtonis','cometTrackers',next);
  ui.notifications.info(p.name+' recorded. Review the source consequences before adjudication.');
 });
}
