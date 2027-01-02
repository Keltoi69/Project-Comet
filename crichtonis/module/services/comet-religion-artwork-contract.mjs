// Shared offline + Foundry artwork matching. Only raster files from exact,
// reviewed subject names; no fuzzy assignment or replacement of custom pages.
export const artExtension=path=>String(path??'').match(/\.(png|jpe?g|webp)$/i)?.[1]?.toLowerCase()??'';
export function normalizedSubjectName(s){return String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');}
export function artFileName(path){const last=String(path??'').replace(/\\/g,'/').split('/').at(-1);try{return decodeURIComponent(last)}catch{return last}}
export const artworkSubjects=catalog=>[...(catalog?.subjects??[]),...(catalog?.supplemental??[])];
export const artworkDestinations=s=>[...(s?.targets??[]),...(s?.referenceTargets??[])];
export function journalArtworkSlots(catalog,primary,target){
 return artworkSubjects(catalog).filter(s=>s.key===primary.key||s.ownerSubject===primary.key)
  .flatMap(subject=>artworkDestinations(subject).filter(t=>t.uuid===target.uuid).map(t=>({subject,target:t})));
}
export function packagedArtworkPaths(catalog){
 const assigned={},missing=[];
 for(const s of artworkSubjects(catalog)){
  const src=catalog.packaged?.[s.key];
  if(typeof src==='string'&&src.startsWith('systems/crichtonis/assets/journal-art/')&&validLocalArtworkPath(src))assigned[s.key]=src;
  else missing.push(s.key);
 }
 return {assigned,missing,unmatched:[],conflicts:[]};
}
export function matchArtworkFiles(catalog,paths,explicit={}){
 const subjects=artworkSubjects(catalog),index=new Map(),byKey=new Map(subjects.map(s=>[s.key,s]));
 for(const s of subjects)for(const n of [s.name,s.key,...s.aliases??[]]){
  const key=normalizedSubjectName(n);if(!index.has(key))index.set(key,new Set());index.get(key).add(s.key);
 }
 const assigned={},unmatched=[],conflicts=[],blockedKeys=new Set();
 for(const file of paths){
  const name=artFileName(file),ext=artExtension(name);if(!ext){unmatched.push(file);continue;}
  const assignedKey=Object.hasOwn(explicit,name)?explicit[name]:null;
  const keys=assignedKey?[assignedKey]:[...(index.get(normalizedSubjectName(name.replace(/\.[^.]+$/,'')))??[])];
  if(keys.length!==1||!byKey.has(keys[0])){(keys.length>1?conflicts:unmatched).push(file);continue;}
  const key=keys[0];if(blockedKeys.has(key)){conflicts.push(file);continue;}
  if(assigned[key]){conflicts.push(file,assigned[key]);delete assigned[key];blockedKeys.add(key);continue;}
  assigned[key]=file;
 }
 // Explicit maps are never silently ignored.
 for(const [file,key] of Object.entries(explicit))if(!paths.some(p=>artFileName(p)===file)||!byKey.has(key))conflicts.push('Mapping: '+file+' -> '+key);
 return {assigned,unmatched,conflicts:[...new Set(conflicts)],missing:subjects.filter(s=>!assigned[s.key]).map(s=>s.key)};
}
export function validLocalArtworkPath(p){
 if(typeof p!=='string'||!p||p.length>500||!artExtension(p)||/[:?#\\\u0000-\u001f]/.test(p)||p.startsWith('/'))return false;
 let decoded;try{decoded=decodeURIComponent(p)}catch{return false;}
 return !/[:?#\\\u0000-\u001f]/.test(decoded)&&decoded.split('/').every(x=>x&&x!=='.'&&x!=='..')&&!decoded.startsWith('/');
}
const flags=p=>p?.flags?.crichtonis??{};
export function artPagePlan(pages,subject,target,src,{replace=false}={}){
 if(!validLocalArtworkPath(src))throw Error('Choose a local PNG, JPEG or WebP image path.');
 const rows=Array.from(pages??[]),existing=rows.filter(p=>flags(p).cometReligionArtwork===subject.key);
 if(existing.length>1)throw Error('Multiple managed artwork pages; reconcile manually.');
 const slot=existing[0],other=rows.find(p=>(p.id??p._id)===target.pageId&&p!==slot);
 if(other)throw Error('Artwork page identity collision; existing page left unchanged.');
 if(slot){
  if(slot.type!=='image')throw Error('Existing artwork slot is not an image.');
  if(slot.src===src)return {operation:'unchanged',id:slot.id??slot._id};
  if(!replace)return {operation:'skip-existing',id:slot.id??slot._id};
  return {operation:'replace',id:slot.id??slot._id,previousSrc:slot.src,data:{src}};
 }
 return {operation:'create',data:{_id:target.pageId,name:subject.name+' — artwork',type:'image',src,image:{caption:subject.name},sort:Math.max(0,...rows.map(p=>Number(p.sort)||0))+100000,ownership:{default:-1},flags:{crichtonis:{cometReligionArtwork:subject.key,cometReligionArtworkSource:target.uuid}}}};
}
// A different sort is harmless when two distinct slots are appended to one
// journal. Replacement must still match the exact previous managed source.
export function sameArtworkPlan(a,b){
 if(!a||!b||a.operation!==b.operation)return false;
 if(a.operation==='create')return a.data._id===b.data._id&&a.data.src===b.data.src;
 return a.id===b.id&&a.previousSrc===b.previousSrc&&a.data?.src===b.data?.src;
}
export function worldReligionTarget(doc,catalog){
 const f=flags(doc),source=doc?._stats?.compendiumSource??doc?._stats?.duplicateSource??doc?.getFlag?.('core','sourceId');
 for(const subject of catalog.subjects??[])for(const target of artworkDestinations(subject)){
  if(source===target.uuid||source===target.uuid.replace(".JournalEntry.","."))return {subject,target};
  if(f.cometReligionSubject===subject.key&&doc.name===target.name){
   if(target.uuid.includes('.crichtonis-pantheons.')&&f.workbookSheet==='Pantheons'||target.uuid.includes('.crichtonis-world-lore.')&&f.v3Lore===true)return {subject,target};
  }
 }
 return null;
}
