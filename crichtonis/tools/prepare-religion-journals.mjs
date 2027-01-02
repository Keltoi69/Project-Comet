// Stable source navigation + asset destinations. Existing documents/pages keep
// their IDs; source text is never replaced and art is added only when supplied.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=n=>JSON.parse(fs.readFileSync(path.join(root,'compendium-source',n+'.json'),'utf8'));
const write=(n,v)=>fs.writeFileSync(path.join(root,'compendium-source',n+'.json'),JSON.stringify(v,null,2)+'\n');
const pantheons=read('pantheons'),lore=read('world-lore'),core=read('core-v3-reference');
const uuid=(pack,j)=>'Compendium.crichtonis.crichtonis-'+pack+'.JournalEntry.'+j._id;
const one=(d,n)=>{const rows=d.filter(j=>j.name===n);if(rows.length!==1)throw Error('Missing or ambiguous source '+n);return rows[0]};
const id=(value)=>crypto.createHash('sha256').update(value).digest('hex').slice(0,16);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const entry=(pack,j)=>({uuid:uuid(pack,j),name:j.name,id:j._id});
const pRoot=one(pantheons,'The Great Truth'),cRoot=one(pantheons,'The Cooperative');
const phub=one(lore,'The Great Truth — faith index'),ehub=one(lore,'The Cooperative — faith index');
const truthChapter=one(core,'114 — The Great Truth and Its Pantheon'),electronicChapter=one(core,'115 — The Electronic Gods and The Cooperative');
const religiousIndex=one(core,'113 — Pantheons of Crichtonis');
const subjects=pantheons.map((j,i)=>{
 const other=one(lore,j.name),electronic=i>=pantheons.indexOf(cRoot),hub=electronic?ehub:phub,faith=electronic?cRoot:pRoot;
 const key=j.flags.crichtonis.workbookSlug;
 const family=electronic?'cooperative':'great-truth';
 const aliases=j===pRoot?['pantheon','the pantheon','the great truth and its pantheon']:j===cRoot?['cooperative','electronic gods','the electronic gods','the electronic gods and the cooperative']:j.name==='Mokshika'?['mokshilka']:[];
 const targets=[entry('pantheons',j),entry('world-lore',other),...(j===faith?[entry('world-lore',hub)]:[])].map(t=>({...t,pageId:id('religion-artwork:'+key+':'+t.uuid)}));
 const chapter=entry('core-v3-reference',electronic?electronicChapter:truthChapter);
 const referenceTargets=j===faith?[{...chapter,pageId:id('religion-artwork:'+key+':'+chapter.uuid)}]:[];
 return {key,name:j.name,family,aliases,targets,referenceTargets,chapter};
});
if(subjects.length!==29||new Set(subjects.map(s=>s.key)).size!==29)throw Error('Expected exactly 29 unique religion subjects.');
const link=t=>'@UUID['+t.uuid+']{'+esc(t.name)+'}';
function navigation(j,pack,links,subject){
 const pId=id('religion-navigation:'+uuid(pack,j));
 const existing=j.pages.find(p=>p._id===pId);
 if(existing&&!existing.flags?.crichtonis?.cometReligionNavigation)throw Error('Navigation page ID collision '+j.name);
 const page={_id:pId,name:'Faith and source references',type:'text',text:{format:1,content:'<p>Continue to the related faith, individual entries, and v3 source text. These are linked reference documents, not additional rules.</p><ul>'+[...new Map(links.filter(x=>x.uuid!==uuid(pack,j)).map(x=>[x.uuid,x])).values()].map(x=>'<li>'+link(x)+'</li>').join('')+'</ul>'},ownership:{default:-1},flags:{crichtonis:{cometReligionNavigation:true,cometReligionSubject:subject}}};
 if(existing)Object.assign(existing,page);else j.pages.push(page);
 j.flags??={};j.flags.crichtonis??={};j.flags.crichtonis.cometReligionSubject=subject;
}
for(const s of subjects){
 const hub=s.family==='cooperative'?ehub:phub,rootJournal=s.family==='cooperative'?cRoot:pRoot;
 const family=subjects.filter(x=>x.family===s.family);
 const related=[...s.targets,entry('world-lore',hub),entry('pantheons',rootJournal),s.chapter,entry('core-v3-reference',religiousIndex)];
 if(s.name===rootJournal.name)related.push(...family.flatMap(x=>x.targets.filter(t=>t.name===x.name)));
 for(const t of s.targets){
  const pack=t.uuid.includes('.crichtonis-pantheons.')?'pantheons':'world-lore';
  navigation(one(pack==='pantheons'?pantheons:lore,t.name),pack,related,s.key);
 }
}
const folders=[];
for(const [family,name,child] of [['great-truth','The Great Truth','Deities'],['cooperative','The Cooperative','Electronic Gods']]){
 const parent=id('religion-folder:'+family),members=id('religion-folder:'+family+':members');
 for(const [key,title,folder] of [[parent,name,null],[members,child,parent]])folders.push({_id:key,name:title,type:'JournalEntry',folder,sorting:'a',sort:0,color:null,description:'',flags:{crichtonis:{cometReligionFolder:true}}});
 for(const subject of subjects.filter(s=>s.family===family))one(pantheons,subject.name).folder=subject.name===name?parent:members;
}
fs.writeFileSync(path.join(root,'compendium-folders','pantheons.json'),JSON.stringify(folders,null,2)+'\n');
write('pantheons',pantheons);write('world-lore',lore);
// Supplemental illustration is a separate managed slot, not a second deity.
const rootSubject=subjects.find(s=>s.key==='the-great-truth');
const iconKey='pantheon-icons';
const supplemental=[{key:iconKey,name:'Pantheon icons',ownerSubject:rootSubject.key,aliases:['pantheon symbols'],targets:[...rootSubject.targets,...rootSubject.referenceTargets].map(t=>({...t,pageId:id('religion-artwork:'+iconKey+':'+t.uuid)}))}];
for(const s of subjects)for(const t of s.referenceTargets){
 const j=one(core,t.name);navigation(j,'core-v3-reference',[...s.targets,...subjects.filter(x=>x.family===s.family).flatMap(x=>x.targets.filter(y=>y.name===x.name)),entry('core-v3-reference',religiousIndex)],s.key);
}
// Keep the existing core index text; add links to both illustrated faiths.
navigation(religiousIndex,'core-v3-reference',[...rootSubject.targets,...subjects.find(s=>s.key==='the-cooperative').targets], 'religion-index');
write('core-v3-reference',core);
// Preserve the installed asset catalogue on subsequent navigation rebuilds.
let packaged={};try{packaged=JSON.parse(fs.readFileSync(path.join(root,'data','religion-artwork.json'),'utf8')).packaged??{}}catch{}
const catalog={version:2,subjects,supplemental,packaged};
fs.writeFileSync(path.join(root,'data','religion-artwork.json'),JSON.stringify(catalog,null,2)+'\n');
console.log(subjects.length+' subjects; '+subjects.reduce((n,s)=>n+s.targets.length,0)+' stable journal destinations; no source text replaced.');
