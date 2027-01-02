import {localCastRows,sourceActorMatches} from './comet-adventure-cast.mjs';
import {adventureSourceRefs,localActorSources} from './comet-adventure-content.mjs';
import {activeWM,serialFor} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
// Source references are private; no automatic imports, rewards, or token placements.
export async function openAdventureStaging(){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 const scene=globalThis.canvas?.scene,flags=scene?.flags?.crichtonis??{};
 const refs=adventureSourceRefs(flags);
 if(!refs.length)return ui.notifications.warn('Open a supplemental staging scene with source references first.');
 const sources=(await Promise.all(refs.map(u=>fromUuid(u).catch(()=>null)))).filter(Boolean);
 const e=s=>foundry.utils.escapeHTML(String(s??''));
 const result=await readForm('Adventure staging — '+scene.name,'<form><p>Source-linked staging. Open a source to review it. Import only an explicitly selected actor; place the token using Foundry’s native actor tools after preparing the map/scale. Actors with incomplete source profiles need WM-confirmed statistics.</p><label>Source<select name="uuid">'+sources.map(d=>'<option value="'+e(d.uuid)+'">'+e(d.documentName)+' — '+e(d.name)+'</option>').join('')+'</select></label><label>Action<select name="mode"><option value="open">Open source</option><option value="import">Import selected Actor to this world</option></select></label></form>',['uuid','mode']);
 if(!result)return;
 const doc=sources.find(d=>d.uuid===result.uuid);if(!doc)return;
 if(result.mode==='open')return doc.sheet?.render({force:true});
 if(result.mode!=='import'||doc.documentName!=='Actor')return ui.notifications.warn('Select an Actor source.');
 const matches=sourceActorMatches(doc.uuid,game.actors);if(matches.length>1)throw Error('Several world copies of this source exist; choose an actual Actor in the Actors directory.');
 if(matches.length===1)return matches[0].sheet.render({force:true});
 if(!await confirmCricDialog({title:'Import source Actor',content:'<p>Import '+e(doc.name)+'? No token, loot, progression, or narrative consequences will be applied.</p>'}))return;
 const actor=await importAdventureActor(doc,scene);return actor?.sheet?.render({force:true});
}

// Read-only supplement browser: WM chooses a real journal, staging scene, or eligible handout.
export async function openAdventureJournalBrowser(){
 if(!activeWM())return;
 const modules=['crichtonis-lights-in-the-deep','crichtonis-pit-of-perdition'].filter(id=>game.modules.get(id)?.active);
 if(!modules.length)return ui.notifications.warn('Enable an independent adventure module first.');
 const esc=s=>foundry.utils.escapeHTML(String(s??''));
 const picks=Array.from(game.packs).filter(p=>modules.includes(p.metadata.packageName??p.metadata.package)||modules.some(id=>p.collection?.startsWith(id+'.'))).filter(p=>['JournalEntry','Scene','Actor','Item'].includes(p.documentName??p.metadata.type));
 const v=await readForm('Adventure reference library','<form><p>Private source navigation. No automatic encounter, map, loot or token changes.</p><label>Supplement pack<select name="pack">'+picks.map(p=>'<option value="'+esc(p.collection)+'">'+esc(p.metadata.label??p.collection)+'</option>').join('')+'</select></label><label>Search by title<input name="query"></label></form>',['pack','query'],'Browse');if(!v)return;
 const pack=picks.find(p=>p.collection===v.pack);if(!pack)return;
 const index=await pack.getIndex();const rows=Array.from(index).filter(row=>String(row.name).toLowerCase().includes(String(v.query??'').toLowerCase()));
 const choice=await readForm('Adventure records','<form><label>Record<select name="id">'+rows.map(r=>'<option value="'+esc(r._id??r.id)+'">'+esc(r.name)+'</option>').join('')+'</select></label><label>Action<select name="mode"><option value="open">Open source / staging record</option><option value="reveal">Reveal selected marked handout through WM workflow</option></select></label></form>',['id','mode'],'Open');if(!choice||!rows.some(r=>(r._id??r.id)===choice.id))return;
 const doc=await pack.getDocument(choice.id);if(!doc)return;
 if(choice.mode==='reveal'){
  if(doc.documentName!=='JournalEntry'||!doc.getFlag('crichtonis','cometPlayerHandout'))return ui.notifications.warn('Only explicitly source-marked player handouts can be revealed.');
  return (await import('./comet-campaign-service.mjs')).revealHandoutDialog(doc.uuid);
 }
 return doc.sheet?.render({force:true});
}


async function importAdventureActor(doc,scene){
 return serialFor('adventure-import:'+doc.uuid,async()=>{
  if(!activeWM()||globalThis.canvas?.scene?.uuid!==scene.uuid)throw Error('Active WasteMaster or scene changed.');
  const matches=sourceActorMatches(doc.uuid,game.actors);
  if(matches.length>1)throw Error('Duplicate world copies of '+doc.name+'; reconcile manually.');
  if(matches.length===1)return matches[0];
  const data=doc.toObject();delete data._id;delete data.folder;delete data._stats;data.ownership={default:0};
  data.flags={...data.flags,crichtonis:{...data.flags?.crichtonis,cometAdventureSource:doc.uuid}};
  const actor=await Actor.create(data,{keepId:false});
  if(!actor||sourceActorMatches(doc.uuid,game.actors).length!==1)throw Error('Actor import readback differs; review actual world Actors.');
  return actor;
 });
}
export async function openLocalAdventureCast(){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 const scene=globalThis.canvas?.scene,refs=localActorSources(scene?.flags?.crichtonis);
 if(!refs.length)return ui.notifications.info('No location-specific actor sources are assigned to this scene.');
 const docs=await Promise.all(refs.map(u=>fromUuid(u).catch(()=>null)));
 const rows=localCastRows(refs,docs,game.actors),e=s=>foundry.utils.escapeHTML(String(s??''));
 const v=await readForm('Location cast preparation — '+scene.name,'<form><p>Source-linked NPCs for this location. Import only an explicitly selected source or all missing local sources; numerical profile review is still required where identified. No tokens, gear awards or encounters are created.</p><ul>'+rows.map(r=>'<li><strong>'+e(r.name)+'</strong> — '+e(r.status)+(r.issue?' · '+e(r.issue):'')+'</li>').join('')+'</ul><label>Source<select name="uuid"><option value="">Select NPC</option>'+rows.filter(r=>r.source&&r.status!=='duplicate').map(r=>'<option value="'+e(r.uuid)+'">'+e(r.name)+'</option>').join('')+'</select></label><label>Action<select name="mode"><option value="open">Open source / imported Actor</option><option value="import">Import selected source if missing</option><option value="all">Import all missing location sources</option></select></label></form>',['uuid','mode'],'Continue');
 if(!v)return;
 const row=rows.find(r=>r.uuid===v.uuid);
 if(v.mode==='open'&&row?.source){const fresh=sourceActorMatches(row.uuid,game.actors);if(fresh.length>1)throw Error('Duplicate copies; select manually.');return (fresh[0]??row.source).sheet?.render({force:true});}
 const wanted=v.mode==='all'?rows.filter(r=>r.status==='missing'):v.mode==='import'&&row?.status==='missing'?[row]:[];
 if(!wanted.length)return ui.notifications.info('No missing selected sources.');
 if(!await confirmCricDialog({title:'Import location cast',content:'<p>Import '+wanted.map(r=>e(r.name)).join(', ')+'? Source gates are retained; no tokens, equipment, or consequences are created.</p>'}))return;
 let done=0;
 try{for(const r of wanted){
  if(!activeWM()||globalThis.canvas?.scene?.uuid!==scene.uuid||!localActorSources(scene.flags?.crichtonis).includes(r.uuid))throw Error('Location or source assignment changed.');
  await importAdventureActor(r.source,scene);done++;
 }}catch(err){throw Error(done+' of '+wanted.length+' source Actors confirmed; inspect the location cast again. '+err.message);}
 ui.notifications.info(done+' location source Actors confirmed. Review incomplete numerical profiles before staging.');
}
