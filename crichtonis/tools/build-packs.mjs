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
const manifest=JSON.parse(await fs.readFile(path.join(root,'system.json'),'utf8'));
const mode=process.argv[2];
if (!['--build','--verify'].includes(mode)) throw new Error('Usage: node tools/build-packs.mjs --build|--verify');
const prefix={Actor:'actors',Item:'items',JournalEntry:'journal'};
const supported={Actor:['items','effects'],Item:['effects'],JournalEntry:['pages']};
const temp=await fs.mkdtemp(path.join(root,'packs','.comet-packs-'));
let preserveRecovery=false;
let primary=0,embedded=0,folderCount=0;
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
  // Compendium Folder documents use the independent Folder collection.
  // The primary document retains its folder ID, not an embedded Folder.
  const folderPath=path.join(root,'compendium-folders',pack.name.replace(/^crichtonis-/,'')+'.json');
  let folders=[];try{folders=JSON.parse(await fs.readFile(folderPath,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const folderIds=new Map(folders.map(f=>[f._id,f]));
  if(folderIds.size!==folders.length)throw Error('Duplicate folder ID '+pack.name);
  for(const folder of folders){
   if(!/^[a-zA-Z0-9]{16}$/.test(folder._id)||folder.type!==pack.type||!folder.name)throw Error('Invalid folder '+pack.name+':'+folder.name);
   const visited=new Set([folder._id]);let parent=folder.folder;
   while(parent){if(!folderIds.has(parent)||visited.has(parent))throw Error('Invalid folder hierarchy '+pack.name+':'+folder.name);visited.add(parent);parent=folderIds.get(parent).folder;}
   add('!folders!'+folder._id,folder);
  }
  if(folders.length)for(const doc of source)if(doc.folder&&!folderIds.has(doc.folder))throw Error('Missing source folder '+pack.name+':'+doc.name);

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
  primary+=source.length;embedded+=expected.size-source.length-folders.length;folderCount+=folders.length;
  console.log(pack.name+': '+source.length+' primary, '+(expected.size-source.length-folders.length)+' embedded, '+folders.length+' folders; exact key/value parity verified');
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
   const failures=[];
   // Preserve recovery copies even if an independent rollback operation fails.
   for(const pack of installed.reverse()){
    try{await fs.rm(path.join(root,pack.path),{recursive:true,force:true});}
    catch(err){failures.push(new Error('Remove new '+pack.name,{cause:err}));}
   }
   for(const pack of moved.reverse()){
    try{await fs.rename(path.join(backup,pack.name),path.join(root,pack.path));}
    catch(err){failures.push(new Error('Restore old '+pack.name,{cause:err}));}
   }
   if(failures.length){preserveRecovery=true;throw new AggregateError([e,...failures],'Pack rollback incomplete; recovery retained at '+temp);}
   throw e;
  }
 }
 console.log(`PASS: ${manifest.packs.length} packs; ${primary} primary and ${embedded} embedded records, ${folderCount} folders. No rule/world changes.`);
} finally {if(!preserveRecovery)await fs.rm(temp,{recursive:true,force:true});}
