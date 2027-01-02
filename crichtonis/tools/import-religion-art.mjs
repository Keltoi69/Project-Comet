// Offline source preparation; run from any directory with Node.js.
// Dry run by default. Native database rebuild is a separate explicit step.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {artExtension,matchArtworkFiles,artPagePlan,artworkSubjects,artworkDestinations} from '../module/services/comet-religion-artwork-contract.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const arg=process.argv.slice(2),value=key=>{const i=arg.indexOf(key);return i<0?null:arg[i+1]};
const input=value('--input'),apply=arg.includes('--apply'),replace=arg.includes('--replace'),map=value('--mapping');
if(!input){console.log('node tools/import-religion-art.mjs --input <image-folder> [--mapping <filename-to-subject.json>] [--apply] [--replace]');process.exit(1);}
const folder=path.resolve(input),catalog=JSON.parse(fs.readFileSync(path.join(root,'data/religion-artwork.json'),'utf8'));
const explicit=map?JSON.parse(fs.readFileSync(map,'utf8')):{};
const files=fs.readdirSync(folder,{withFileTypes:true}).filter(f=>f.isFile()&&artExtension(f.name)).map(f=>f.name).sort();
const result=matchArtworkFiles(catalog,files,explicit);
console.log(JSON.stringify({...result,mode:apply?'apply':'dry-run'},null,2));
if(result.conflicts.length)throw Error('Ambiguous artwork naming. Resolve conflicts before applying.');
const paths=new Map(),records=new Map(),actions=[];
function recordsFor(pack){
 const f=path.join(root,'compendium-source',pack+'.json');
 if(!records.has(f))records.set(f,JSON.parse(fs.readFileSync(f,'utf8')));
 return records.get(f);
}
function rasterSignature(bytes,ext){
 if(ext==='png')return bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(ext==='webp')return bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
 return bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
}
for(const s of artworkSubjects(catalog)){
 const file=result.assigned[s.key];if(!file)continue;
 const ext=artExtension(file),source=path.join(folder,file),bytes=fs.readFileSync(source),asset='assets/journal-art/'+s.key+'.'+ext,src='systems/crichtonis/'+asset,destination=path.join(root,asset);
 if(bytes.length<16||bytes.length>50*1024*1024||!rasterSignature(bytes,ext))throw Error('Invalid raster file or size: '+file);
 if(fs.existsSync(destination)&&!fs.readFileSync(destination).equals(bytes)&&!replace)throw Error('Different artwork exists at '+asset+'; use --replace only after review.');
 const planned=[];
 for(const t of artworkDestinations(s)){
  const pack=t.uuid.match(/^Compendium\.crichtonis\.crichtonis-(pantheons|world-lore|core-v3-reference)\.JournalEntry\.[a-zA-Z0-9]{16}$/)?.[1];
  if(!pack)throw Error('Unsupported artwork destination: '+t.uuid);
  const j=recordsFor(pack).find(j=>j._id===t.id);
  if(!j||j.name!==t.name||j.flags?.crichtonis?.cometReligionSubject!==(s.ownerSubject??s.key))throw Error('Journal identity/catalog mismatch '+t.uuid);
  const plan=artPagePlan(j.pages,s,t,src,{replace});planned.push({j,plan,t});
 }
 if(planned.some(x=>x.plan.operation==='skip-existing')){console.log('SKIP existing subject artwork: '+s.name);continue;}
 paths.set(destination,bytes);catalog.packaged??={};catalog.packaged[s.key]=src;
 for(const {j,plan,t} of planned){
  actions.push({subject:s.name,journal:t.uuid,operation:plan.operation});
  if(plan.operation==='create')j.pages.push(plan.data);
  else if(plan.operation==='replace')Object.assign(j.pages.find(p=>p._id===plan.id),plan.data);
 }
}
console.log(JSON.stringify(actions,null,2));
if(!apply){console.log('Dry run only; nothing changed. Use --apply after review.');process.exit(0);}
for(const [destination,bytes] of paths){fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,bytes);}
for(const [f,data] of records){const tmp=f+'.artwork.tmp';fs.writeFileSync(tmp,JSON.stringify(data,null,2)+'\n');fs.renameSync(tmp,f);}
const catalogPath=path.join(root,'data/religion-artwork.json');fs.writeFileSync(catalogPath+'.tmp',JSON.stringify(catalog,null,2)+'\n');fs.renameSync(catalogPath+'.tmp',catalogPath);
console.log('Applied '+paths.size+' images to '+actions.filter(a=>a.operation!=='unchanged').length+' journals. Rebuild and verify native packs before publishing.');
