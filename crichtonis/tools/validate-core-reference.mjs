import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {OCCUPATION_CONTRACT} from '../module/data/v3-occupation-contract.mjs';
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const m=json(path.join(base,'system.json'));
const src=n=>json(path.join(base,'compendium-source',n+'.json'));
const docs=src('core-play-reference'),lore=src('world-lore'),origins=src('origins');
const byUuid=new Map();
const modules=path.resolve(base,'../modules');
const packages=[[base,m]];
if(fs.existsSync(modules))for(const dir of fs.readdirSync(modules).filter(x=>x.startsWith('crichtonis-'))){
 const loc=path.join(modules,dir),manifest=path.join(loc,'module.json');if(fs.existsSync(manifest))packages.push([loc,json(manifest)]);
}
for(const [loc,pkg] of packages)for(const p of pkg.packs){
 const rows=json(path.join(loc,'compendium-source',p.name.replace(/^crichtonis-/,'')+'.json'));
 for(const d of rows){const key='Compendium.'+pkg.id+'.'+p.name+'.'+p.type+'.'+d._id;assert(!byUuid.has(key));byUuid.set(key,d);}
}
const links=d=>[...JSON.stringify(d.pages).matchAll(/@UUID\[(Compendium\.[^\]]+)\]/g)].map(m=>m[1]);
for(const [n,expected] of [['core-play-reference',22],['world-lore',10]]){
 const rows=json(path.join(base,'compendium-folders',n+'.json'));assert.equal(rows.length,expected);
 const ids=new Set(rows.map(r=>r._id));assert.equal(ids.size,expected);
 for(const d of src(n))if(d.folder)assert(ids.has(d.folder),d.name);
 for(const d of rows)if(d.folder)assert(ids.has(d.folder),d.name);
}
assert.equal(docs.length,113);assert.equal(lore.length,57);
assert.equal(lore.filter(d=>!d.flags.crichtonis.coreNavigationHub).length,53);
let resolved=0;
for(const d of [...docs,...lore])for(const ref of links(d)){assert(byUuid.has(ref),d.name+' broken link '+ref);resolved++;}
for(const o of origins){
 const entry=docs.filter(d=>d.flags.crichtonis.originId===o._id);
 assert.equal(entry.length,1,o.name);
 if(o.type==='occupation'){
  const all=JSON.stringify(entry[0].pages);
  for(const feature of OCCUPATION_CONTRACT[o.name].features)assert(all.includes(feature.name.replace(/&/g,'&amp;').replace(/'/g,'&#39;').replace(/"/g,'&quot;')),o.name+' '+feature.name);
 }
}
const players=m.packs.find(p=>p.name==='crichtonis-core-play-reference').ownership.PLAYER;
assert.equal(players,'OBSERVER');assert.equal(m.packs.find(p=>p.name==='crichtonis-world-lore').ownership.PLAYER,'NONE');
for(const d of docs)for(const ref of links(d))assert(!ref.includes('.crichtonis-world-lore.'),'Player reference points to WM-only lore');
let sceneRefs=0;
for(const [loc,pkg] of packages.slice(1)){
 if(!pkg.id.match(/lights-in-the-deep|pit-of-perdition/))continue;
 for(const s of json(path.join(loc,'compendium-source','location-scenes.json'))){
  const flags=s.flags.crichtonis;
  assert(flags.cometMaplessStaging&&flags.cometNeedsWMScale,s.name);
  const dossier=byUuid.get(flags.cometLocationDossier);assert(dossier?.flags?.crichtonis?.cometSceneReference==='Compendium.'+pkg.id+'.location-scenes.Scene.'+s._id,s.name+' missing dossier');
  for(const k of ['cometActorSources','cometLocationJournals','cometItemSources','cometLocalActorSources','cometLocalItemSources','cometLocalHandoutSources'])for(const ref of flags[k]??[]){assert(byUuid.has(ref),s.name+' broken staging link '+ref);sceneRefs++;}
 }
}
console.log('PASS: 113 player references, 57 lore records, 32 folders, '+resolved+' links; '+sceneRefs+' optional scene references checked.');
