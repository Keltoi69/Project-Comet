import {batch,ok,eq} from './quench-fixtures.mjs';
import {CrichtonisModifierEngine} from '../services/modifier-engine.mjs';
import {checkContextTags,checkContextText,occupationCheckAdjustments} from '../data/v3-occupation-contract.mjs';
import {MONTHS,YEAR_DAYS,HOURS_PER_DAY} from '../services/comet-calendar-contract.mjs';
const scope='crichtonis';
const getPack=name=>game.packs.get(scope+'.crichtonis-'+name);
const refs=html=>[...String(html).matchAll(/@UUID\[(Compendium\.crichtonis\.crichtonis-[\w-]+\.(?:Item|JournalEntry)\.[a-zA-Z0-9]{16})\]/g)].map(m=>m[1]);
const allText=d=>Array.from(d.pages).map(p=>p.text.content).join('\n');
async function checkFolders(pack,docs,n){
 const folders=pack.folders?.contents??Array.from(pack.folders?.values?.()??[]);
 eq(folders.length,n,'Native folder count');
 const ids=new Set(folders.map(f=>f.id));ok(folders.some(f=>f.folder),'Nested folder missing');
 for(const d of docs){const key=d.folder?.id??d._source.folder;if(key)ok(ids.has(key),'Unknown folder '+key);}
 for(const f of folders){const parent=f.folder?.id??f._source?.folder;if(parent)ok(ids.has(parent),'Unknown folder parent '+parent);}
}
batch('coreReference','Core v3 player reference and world lore hierarchy',[
 ['No extra automatic success from descriptive names, disabled features or generic gear tags',()=>{
  for(const name of ['Sacred Alchemist','Spellbrand Illuminator','Golem Crafter','Mechanic','Jacks']){
   const a={system:{occupation:name,background:'Engineer',freeformFeatures:['Chymist']},items:[{type:'feat',name:'Printmaker',system:{active:false}}]};
   eq(CrichtonisModifierEngine.rollBonus(a,{tags:['alchemy','chemical','repair','print','craft','gem']}).autoSuccesses,0);
  }
  eq(occupationCheckAdjustments('Mechanic',{tags:['ordinary-crafting']}).difficultyReduction,1);
  eq(occupationCheckAdjustments('The Liaison',{tags:['resist-mutation']}).autoSuccesses,1);
 },'pure'],
 ['Occupation and contextual species checks preserve their independent tags',()=>{
  eq(checkContextTags(' mediate-factions ; NON-toiler | mediate-factions').join(','),'mediate-factions,non-toiler');
  eq(occupationCheckAdjustments('Negotiators',{tags:['mediate-factions','non-toiler']}).difficultyReduction,2);
  ok(checkContextText({targetType:'faction',tags:['non-toiler']}).includes('non-toiler'));
  eq(occupationCheckAdjustments('Negotiators',{tags:['not-mediate-factions']}).difficultyReduction,0);
 },'pure'],
 ['Calendar values are derived from the shared Trade Tribes contract',()=>{eq(MONTHS.length,12);eq(YEAR_DAYS,341);eq(HOURS_PER_DAY,25);},'pure'],
 ['Every origin has one linked player reference and all links resolve',async()=>{
  const pack=getPack('core-play-reference');ok(pack);const docs=await pack.getDocuments();eq(docs.length,113);
  const origins=await getPack('origins').getDocuments();
  for(const origin of origins){const matches=docs.filter(d=>d.getFlag(scope,'originId')===origin.id);eq(matches.length,1,origin.name);ok(refs(allText(matches[0])).includes(origin.uuid),origin.name);}
  for(const uuid of new Set(docs.flatMap(d=>refs(allText(d))))){ok(await fromUuid(uuid),'Broken link '+uuid);}
  eq(docs.filter(d=>d.getFlag(scope,'category')==='occupation').length,27);
  for(const d of docs.filter(d=>d.getFlag(scope,'category')==='occupation'))ok(allText(d).includes('Occupation features'),d.name);
  const cal=docs.find(d=>d.name==='Tracking Time in the New World');ok(cal);for(const m of MONTHS)ok(allText(cal).includes(m.name));
 },'read'],
 ['Native nested folder collections and lore cross-links load',async()=>{
  const p=getPack('core-play-reference'),l=getPack('world-lore');ok(p&&l);
  await checkFolders(p,await p.getDocuments(),22);const lore=await l.getDocuments();await checkFolders(l,lore,10);
  const oath=lore.find(d=>d.name==='Oath Sworn — peoples');
  for(const name of ['High Born','Wiseacres','Commoners','Toilers','The Lost','Oath Sworn of the Great Truth','The Great Truth']){const d=lore.find(x=>x.name===name);ok(d);ok(refs(allText(oath)).includes(d.uuid),name);}
  for(const name of ['The Great Truth','The Cooperative']){
   const religion=lore.find(d=>d.name===name),links=refs(allText(religion));
   eq(lore.filter(d=>d.getFlag(scope,'category')==='deity'&&links.includes(d.uuid)).length,name==='The Great Truth'?14:13);
  }
 },'read'],
 ['Reference and lore packs maintain distinct publication permissions',()=>{
  const packs=Array.from(game.system.packs);eq(packs.find(p=>p.name==='crichtonis-core-play-reference').ownership.PLAYER,'OBSERVER');eq(packs.find(p=>p.name==='crichtonis-world-lore').ownership.PLAYER,'NONE');
 },'read']
]);
