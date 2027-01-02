// Preserve core journal identities; bring narrative context and approved source navigation
// into existing reference pages. No rule, item grant or actor stats are changed.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const src=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../compendium-source');
const read=n=>JSON.parse(fs.readFileSync(path.join(src,n+'.json'),'utf8'));
const write=(n,d)=>fs.writeFileSync(path.join(src,n+'.json'),JSON.stringify(d,null,2)+'\n');
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(pack,type,d)=>'@UUID[Compendium.crichtonis.crichtonis-'+pack+'.'+type+'.'+d._id+']{'+e(d.name)+'}';
const core=read('core-v3-reference'), play=read('core-play-reference'), lore=read('world-lore'), origins=read('origins');
const ref=n=>core.find(d=>d.name.startsWith(n+' — '));
const firstProse=d=>{
 const t=d.pages[0].text.content;
 const body=t.replace(/^<p class="hint">.*?<\/p>/s,'');
 return body.match(/<p>(?!<em>)(.*?)<\/p>/s)?.[0]??'';
};
const sections=[['Psy powers','092','148'],['Mutations and mutation chains','093','171'],['Augmentations','094','191'],['Toiler affinities','095','218']];
for(const [name,chapter,appendix] of sections){
 const d=play.find(x=>x.name===name),c=ref(chapter),a=ref(appendix),p=d.pages[0].text;
 const intro='<section data-comet-ability-narrative="true"><h2>In the New World</h2>'+firstProse(c)+firstProse(a)+'<p>Read the complete '+link('core-v3-reference','JournalEntry',c)+' and '+link('core-v3-reference','JournalEntry',a)+'. The approved rules and linked ability records govern individual effects.</p></section>';
 p.content=intro+p.content.replace(/<section data-comet-ability-narrative="true">.*?<\/section>/s,'');
}
for(const d of lore){
 const c=d.flags?.crichtonis?.category;
 if(!['species','society'].includes(c))continue;
 const origin=origins.find(o=>o.name===d.name), player=play.find(p=>p.name===d.name&&p.flags?.crichtonis?.originId===origin?._id);
 if(!origin||!player)continue;
 const p=d.pages[0].text, extra='<section data-comet-creation-link="true"><h3>Character creation reference</h3><p>'+link('core-play-reference','JournalEntry',player)+' · '+link('origins','Item',origin)+'</p><p>The lore describes the people; the origin contains the creation grants, eligibility and choices.</p></section>';
 p.content=p.content.replace(/<section data-comet-creation-link="true">.*?<\/section>/s,'')+extra;
}
write('core-play-reference',play);write('world-lore',lore);
console.log('Updated four ability narrative references and lore-to-origin navigation.');
