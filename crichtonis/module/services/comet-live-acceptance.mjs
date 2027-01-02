// Explicit disposable-world smoke test. Never run on ready or in production.
// It does not replace multi-client, canvas, UI, permission or migration acceptance.
import {activeWM} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
import {RECORD_TYPES} from './comet-record-pages.mjs';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
export async function runLiveAcceptance(){
 if(!activeWM())throw Error('Only the active WasteMaster may run live acceptance.');
 const world=game.world?.title??game.world?.id??'';
 const v=await readForm('Native Foundry smoke — disposable test world ONLY','<form><p>Creates disposable native Actor, Item and private Journal test documents. It does not test other live clients or migrate the world. Run only in a newly created test world, with backups. Test documents are retained for inspection; remove manually afterwards. World: '+esc(world)+'</p><label>Type DISPOSABLE TEST WORLD<input name="confirmation"></label></form>',['confirmation'],'Run native smoke test');
 if(v?.confirmation!=='DISPOSABLE TEST WORLD')return;
 const tag='[COMET ACCEPTANCE '+foundry.utils.randomID()+']',results=[],docs=[];
 const run=async(label,fn)=>{try{const msg=await fn();results.push({label,status:'PASS',message:msg??''});}catch(err){results.push({label,status:'FAIL',message:String(err.message??err)});}};
 const models=CONFIG.Item.dataModels??{},actors=CONFIG.Actor.dataModels??{};
 for(const type of Object.keys(models)){
  await run('Item model: '+type,async()=>{
   if(!game.system.documentTypes?.Item?.includes?.(type)&&!Object.hasOwn(models,type))throw Error('Unregistered Item subtype');
   const d=await Item.create({name:tag+' '+type,type,ownership:{default:0}});if(!d)throw Error('Native create returned no document');docs.push(d.uuid);
   const next=tag+' '+type+' saved';await d.update({name:next});const loaded=await fromUuid(d.uuid);
   if(!loaded||loaded.name!==next||loaded.type!==type)throw Error('Native update / resolution failed');return d.uuid;
  });
 }
 for(const type of Object.keys(actors)){
  await run('Actor model: '+type,async()=>{
   const d=await Actor.create({name:tag+' '+type,type,ownership:{default:0}});if(!d)throw Error('Native create returned no document');docs.push(d.uuid);
   const next=tag+' '+type+' saved';await d.update({name:next});const loaded=await fromUuid(d.uuid);
   if(!loaded||loaded.name!==next||loaded.type!==type)throw Error('Native update / resolution failed');return d.uuid;
  });
 }
 await run('Private custom JournalEntryPage models',async()=>{
  const j=await JournalEntry.create({name:tag+' private pages',ownership:{default:0},pages:[]});if(!j)throw Error('Journal creation failed');docs.push(j.uuid);
  for(const type of ['settlement',...Object.keys(RECORD_TYPES)]){
   const [p]=await j.createEmbeddedDocuments('JournalEntryPage',[{name:tag+' '+type,type,ownership:{default:-1}}]);if(!p||p.type!==type)throw Error('Page creation failed: '+type);
   const key=type==='settlement'?'wmNotes':'notes';const expected='Acceptance test '+type;await p.update({['system.'+key]:expected});
   if(p.system?.[key]!==expected)throw Error('Page metadata failed to persist: '+type);
  }
  return j.uuid;
 });
 await run('Active package source packs',async()=>{
  for(const p of game.packs){if(!String(p.collection).startsWith('crichtonis'))continue;const idx=await p.getIndex();if(!idx?.size&&!idx?.length)throw Error('Missing/empty pack: '+p.collection);}return 'Index read only';
 });
 const rec={version:game.system.version,foundry:game.version,world,tag,at:new Date().toISOString(),results,documents:docs};
 console.log('Crichtonis native acceptance',rec);
 const content='<h2>Native smoke results</h2><p>'+esc(tag)+' — '+results.filter(r=>r.status==='PASS').length+'/'+results.length+' passed. Retained only marked test documents. This is not multi-client or full live certification.</p><ul>'+results.map(r=>'<li>'+esc(r.status+' '+r.label+' — '+r.message)+'</li>').join('')+'</ul>';
 await readForm('Native acceptance results','<form>'+content+'</form>',[],'Close');return rec;
}
