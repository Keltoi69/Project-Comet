// Compile from the authoritative JSON arrays into the V14 LevelDB key layout
// observed in the supplied system. Use installed classic-level 3.0.0.
// No game data or document IDs are generated here. Build only from reviewed source.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
const require=createRequire(import.meta.url);
const {ClassicLevel}=require(process.env.CRICHTONIS_LEVEL_MODULE || 'classic-level');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(await fs.readFile(path.join(root,'module.json'),'utf8'));
const mode=process.argv[2];
if (!['--build','--verify'].includes(mode)) throw new Error('Usage: node tools/build-packs.mjs --build|--verify');
const prefix={Actor:'actors',Item:'items',JournalEntry:'journal'};
const supported={Actor:['items','effects'],Item:['effects'],JournalEntry:['pages']};
const temp=await fs.mkdtemp(path.join(root,'packs','.comet-packs-'));
let primary=0,embedded=0;
try {
 for (const pack of manifest.packs) {
  const p=prefix[pack.type];if(!p)throw new Error('Unsupported pack type '+pack.type);
  const dest=path.resolve(root,pack.path);
  if(dest!==path.join(root,'packs',pack.name))throw new Error('Unexpected path '+pack.path);
  const source=JSON.parse(await fs.readFile(path.join(root,'compendium-source',pack.name.replace(/^crichtonis-/,'')+'.json'),'utf8'));
  const expected=new Map();
  const add=(k,v)=>{if(expected.has(k))throw new Error('Duplicate key '+k);expected.set(k,v);};
  // Embedded records use a scoped parent ID; primary values retain the ordered ID list.
  const split=(doc,kind,ancestors=[])=>{
   if(!doc._id || typeof doc._id!=='string'||doc._id.includes('.')||doc._id.includes('!'))throw new Error('Missing/invalid source key '+pack.name+':'+doc.name);
   const ids=[...ancestors,doc._id], clone=structuredClone(doc);
   const fields=kind==='actors'?supported.Actor:kind==='items'?supported.Item:kind==='journal'?supported.JournalEntry:kind==='actors.items'?['effects']:[];
   for(const key of fields){
    if(!Array.isArray(doc[key]))continue;
    clone[key]=doc[key].map(child=>split(child,kind+'.'+key,ids));
   }
   add('!'+kind+'!'+ids.join('.'),clone);return doc._id;
  };
  for(const doc of source)split(doc,p);
  // Verify on a temporary copy: LevelDB opens may modify logs/manifest files.
  const testPath=path.join(temp,pack.name);
  if(mode==='--verify')await fs.cp(dest,testPath,{recursive:true,errorOnExist:true});
  const db=new ClassicLevel(testPath,{valueEncoding:'json',createIfMissing:mode==='--build'});
  await db.open();
  try {
   if(mode==='--build')await db.batch([...expected].map(([key,value])=>({type:'put',key,value})));
   const seen=new Set();
   for await(const [key,value] of db.iterator()){
    if(!expected.has(key)||!isDeepStrictEqual(value,expected.get(key)))throw new Error('Pack record mismatch '+pack.name+' '+key);
    seen.add(key);
   }
   if(seen.size!==expected.size)throw new Error('Pack count mismatch '+pack.name+': '+seen.size+' vs '+expected.size);
  } finally {await db.close();}
  primary+=source.length;embedded+=expected.size-source.length;
  console.log(pack.name+': '+source.length+' primary, '+(expected.size-source.length)+' embedded; exact key/value parity verified');
 }
 if(mode==='--build'){
  // All staged packs verified before any replacement. Keep old directories outside the active path during commit.
  const backup=path.join(temp,'old');await fs.mkdir(backup);
  const installed=[], moved=[];
  try {
   for(const pack of manifest.packs){
    const dest=path.join(root,pack.path);
    try{await fs.rename(dest,path.join(backup,pack.name));moved.push(pack);}catch(e){if(e.code!=='ENOENT')throw e;}
    // Staging lives under the same packs directory, allowing atomic renames.
    await fs.rename(path.join(temp,pack.name),dest);installed.push(pack);
   }
  }catch(e){
   for(const pack of installed)await fs.rm(path.join(root,pack.path),{recursive:true,force:true});
   for(const pack of moved)await fs.rename(path.join(backup,pack.name),path.join(root,pack.path));
   throw e;
  }
 }
 console.log(`PASS: ${manifest.packs.length} packs; ${primary} primary and ${embedded} embedded records. No rule/world changes.`);
} finally {await fs.rm(temp,{recursive:true,force:true});}
