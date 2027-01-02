// Reproducible navigation layer using the already-distributed system source.
// Uses distributed manuscript prose for narrative context; no item grants or rule values are changed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {OCCUPATION_CONTRACT, REQUIRED_OCCUPATION_ASSETS, speciesRoleReview, speciesLanguageGrants} from '../module/data/v3-occupation-contract.mjs';
import {MONTHS, YEAR_DAYS, HOURS_PER_DAY} from '../module/services/comet-calendar-contract.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'), src=path.join(root,'compendium-source'), foldersDir=path.join(root,'compendium-folders');
const read=n=>JSON.parse(fs.readFileSync(path.join(src,n+'.json'),'utf8'));
const write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
const id=(...parts)=>crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0,16);
const e=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const link=(pack,type,doc)=>'@UUID[Compendium.crichtonis.crichtonis-'+pack+'.'+type+'.'+doc._id+']{'+e(doc.name)+'}';
const list=rows=>'<ul>'+rows.map(v=>'<li>'+v+'</li>').join('')+'</ul>';
const para=v=>'<p>'+e(v)+'</p>';
const head=v=>'<h2>'+e(v)+'</h2>';
const page=(key,name,content)=>({_id:id(key,'page',name),name,type:'text',text:{format:1,content}});
const families={
 Humanity:['Humans','Human Purists','Augmented Humans'],
 Inheritors:['Mutants','Robots','Insectoids'],
 'The Fallen':['Chasers','The Foo','Squamch'],
 'Oath Sworn':['High Born','Wiseacres','Commoners','Toilers']
};
const roleGroups={
 Storytellers:['The Liaison','Statesmen','Negotiators'],Sorcerers:['Lairds','Psychshows','Gnodes'],
 Builders:['Golem Crafter','Mechanic','Clockheads'],Users:['The Spirited','Lifters','Mantled'],
 Docs:['Sacred Alchemist','Field Medic','Cyber Shaman'],Warriors:['Spellbrand Illuminator','Specialists','Blender'],
 Wranglers:['Oracles','Jacks','Mech Therapists'],Riders:['Aetheric Pilots','Tamers','Symbiants'],
 'Star Chasers':['Starlight Delver','Stellar Scraper','Star Wranglers']
};
const findGroup=(groups,name)=>Object.keys(groups).find(k=>groups[k].includes(name));
const folderFactory=pack=>{const rows=[];return {rows,make(name,parent=null){const key=id(pack,'folder',parent??'',name);rows.push({_id:key,name,type:'JournalEntry',folder:parent,sorting:'a',sort:0,color:null,description:'',flags:{}});return key;}};};
fs.mkdirSync(foldersDir,{recursive:true});
// Keep old journal identities and original pages; refresh only our generated navigation.
const lore=read('world-lore').filter(d=>!d.flags?.crichtonis?.coreNavigationHub);
const lf=folderFactory('world-lore');
const lr={species:lf.make('Peoples'),society:lf.make('Societies'),faction:lf.make('Factions'),faith:lf.make('Faiths')};
const sf=Object.fromEntries(Object.keys(families).map(n=>[n,lf.make(n,lr.species)]));
const ff=Object.fromEntries(['The Great Truth','The Cooperative'].map(n=>[n,lf.make(n,lr.faith)]));
const lookup=n=>{const d=lore.find(x=>x.name===n);if(!d)throw Error('Missing lore record: '+n);return d;};
const category=d=>d.flags.crichtonis.category;
const godSets={};
for(const faith of Object.keys(ff)){
 const start=lore.findIndex(d=>d.name===faith);
 godSets[faith]=lore.slice(start+1).filter((d,i,a)=>category(d)==='deity'&&a.slice(0,i).every(x=>category(x)==='deity'));
}
const loreLink=d=>link('world-lore','JournalEntry',d);
const hubs={};
for(const [name,members] of Object.entries(families)){
 const key=id('world-lore','hub',name);
 const hub={_id:key,name:name+' — peoples',folder:sf[name],pages:[page(key,'Peoples',list(members.map(n=>loreLink(lookup(n)))))],flags:{crichtonis:{v3Lore:true,category:'species family',coreNavigationHub:true}}};
 if(name==='Oath Sworn')hub.pages[0].text.content+=head('Society, faction and faith')+list(['The Lost','Oath Sworn of the Great Truth','The Great Truth'].map(n=>loreLink(lookup(n))));
 hubs[name]=hub;
}
const rootIndex=lookup('Peoples, Factions and Faiths');
for(const d of lore){
 const c=category(d), family=findGroup(families,d.name), faith=Object.keys(ff).find(n=>d.name===n||d.name===n+' — faith index'||godSets[n].includes(d));
 d.folder=family?sf[family]:faith?ff[faith]:lr[c]??null;
 d.pages=d.pages.filter(p=>p._id!==id(d._id,'page','Linked references'));
 let related=[];
 if(family)related=[hubs[family],...(family==='Oath Sworn'?['The Lost','Oath Sworn of the Great Truth','The Great Truth'].map(lookup):[])];
 if(d.name==='The Lost'||d.name==='Oath Sworn of the Great Truth')related.push(hubs['Oath Sworn'],...['The Lost','Oath Sworn of the Great Truth','The Great Truth'].filter(n=>n!==d.name).map(lookup));
 if(faith)related.push(...[lookup(faith),lookup(faith+' — faith index'),...(c==='deity'?[]:godSets[faith])].filter(x=>x!==d));
 if(d===rootIndex)related=[...Object.values(hubs),...lore.filter(x=>['society','faction','religion'].includes(category(x)))];
 else related.push(rootIndex);
 d.pages.push(page(d._id,'Linked references',list([...new Map(related.map(x=>[x._id,x])).values()].map(loreLink))));
}
for(const h of Object.values(hubs)){h.pages[0].text.content+=para('Return to the setting index:')+'<p>'+loreLink(rootIndex)+'</p>';lore.push(h);}
write(path.join(src,'world-lore.json'),lore);write(path.join(foldersDir,'world-lore.json'),lf.rows);
// Player references link to visible original Items and summarize only verified rules.
const pl='core-play-reference', pf=folderFactory(pl), docs=[];
const roots=Object.fromEntries(['Start here','Peoples','Societies','Occupations','Backgrounds','Time, language and travel','Equipment and abilities','Rules at the table','World and faith'].map(n=>[n,pf.make(n)]));
const speciesFolders=Object.fromEntries(Object.keys(families).map(n=>[n,pf.make(n,roots.Peoples)]));
const roleFolders=Object.fromEntries(Object.keys(roleGroups).map(n=>[n,pf.make(n,roots.Occupations)]));
function journal(name,folder,content,category,extra={}){
 const key=id(pl,'journal',name);
 const d={_id:key,name,folder,pages:[page(key,name,content)],flags:{crichtonis:{corePlayReference:true,category,...extra}}};docs.push(d);return d;
}
const jl=d=>link(pl,'JournalEntry',d), origin=read('origins'), originRef=d=>link('origins','Item',d);
const originDocs=new Map();
for(const d of origin){
 const s=d.system, role=findGroup(roleGroups,d.name), family=findGroup(families,d.name);
 const folder=d.type==='species'?speciesFolders[family]:d.type==='occupation'?roleFolders[role]:roots[d.type==='society'?'Societies':'Backgrounds'];
 if(!folder)throw Error('Unclassified origin '+d.name);
 let content='<p>'+originRef(d)+'</p>'+para('Use this origin in character creation. The linked origin contains the current grants, eligibility, and kit choices; reading this journal does not add anything to a character.');
 if(d.type==='occupation'){
  const r=OCCUPATION_CONTRACT[d.name];if(!r)throw Error('Missing occupation feature contract '+d.name);
  content+=head('Occupation features')+r.features.map(f=>'<h3>'+e(f.name)+'</h3>'+para(f.summary.replace('WM adjudication','WasteMaster adjudication'))).join('');
  const mode=r.mode==='speakRead'?'spoken and read':'spoken';
  content+=head('Starting languages')+para('Choose '+r.ancient+' ancient and '+r.modern+' modern languages ('+mode+'). Select the allowed languages during character creation.');
  const a=REQUIRED_OCCUPATION_ASSETS[d.name];if(a)content+=head('Required controlled asset')+para('Character creation requires '+a.count+' '+(a.name||a.kind)+(a.tag?' meeting the '+a.tag+' requirement':'')+'. Resolve this choice before finalizing the character.');
 }else if(d.type==='species'){
  const review=speciesRoleReview(d.name,'chosen background','chosen occupation');
  if(review)content+=head('Creation requirement')+para(review);
  const langs=speciesLanguageGrants(d.name,s.grants?.languages??[]);
  if(langs.length)content+=head('Fixed starting languages')+list(langs.map(l=>e(l.name)+' — '+e(({spokenOnly:'spoken',speakRead:'spoken and read',readWrite:'read and written',full:'spoken, read and written',speakReadWrite:'spoken, read and written',broken:'broken speech'})[l.grantMode]??'see the linked origin for literacy')));
  if(['Chasers','The Foo'].includes(d.name))content+=para('GeneLock prevents acquisition of new mutations after character creation.');
  if(d.name==='Toilers')content+=para('Toilers can express themselves in Crystallin; in other languages, their expression is limited to one word.');
 }
 const j=journal(d.name,folder,content,d.type,{originId:d._id});originDocs.set(d.name,j);
}
const speciesHubs=Object.entries(families).map(([name,members])=>journal(name+' — peoples',speciesFolders[name],list(members.map(n=>jl(originDocs.get(n)))),'species family'));
const roleHubs=Object.entries(roleGroups).map(([name,members])=>journal(name+' — occupations',roleFolders[name],list(members.map(n=>jl(originDocs.get(n)))),'occupation family'));
for(const [type,name,folder,entries] of [
 ['species','Species',roots.Peoples,speciesHubs],['occupation','Occupations',roots.Occupations,roleHubs],
 ['society','Societies',roots.Societies,origin.filter(x=>x.type==='society').map(x=>originDocs.get(x.name))],
 ['background','Backgrounds',roots.Backgrounds,origin.filter(x=>x.type==='background').map(x=>originDocs.get(x.name))]
])journal(name,folder,list(entries.map(jl)),type+' index');
const abilities=[
 ['psy-powers','Psy powers','psypower'],['mutations','Mutations and mutation chains','mutation'],
 ['toiler-affinities','Toiler affinities','toilerAffinity'],['augmentations','Augmentations','augmentation'],
 ['gems','Gems','gem'],['feats','Feats','feat']
];
for(const [pack,name,type] of abilities){
 const rows=read(pack).filter(d=>d.type===type&&!d.flags?.crichtonis?.progressionReferenceOnly&&!d.system.referenceOnly);
 const groups=new Map();
 for(const d of rows){const k=d.flags?.crichtonis?.progressionFamilyKey??d.name;const a=groups.get(k)||[];a.push(d);groups.set(k,a);}
 const content=para('These are links to the existing game records. Where an ability has multiple tiers, read the entries in order and consult the advancement requirements before acquiring a later tier. Not every effect is automatic; the WasteMaster resolves effects that require a ruling.')+
 [...groups.values()].map(a=>{
  a.sort((x,y)=>(Number(x.system.tier)||0)-(Number(y.system.tier)||0)||x.name.localeCompare(y.name));
  const label=a[0].name.replace(/\s*\(Tier \d+\)$/i,'');
  // Reuse only clean, already-distributed descriptive text, never inferred or
  // implementation language. The linked record remains the source of effects.
  const cleanDescription=d=>{
    let raw=String(d.system.description??'').split(/\n\s*\nPractical effects:/i)[0].trim();
    raw=raw.replace(/^Practical effects:\s*/i,'');
    if(!raw||/<[^>]+>/.test(raw)||/inferred|foundry|compendium|resolver|placeholder|reference entry|reference choice|schema|developer|workbook|source row|import|template/i.test(raw))return '';
    return raw;
  };
  return head(label)+a.map(d=>'<p>'+link(pack,'Item',d)+(cleanDescription(d)?' — '+e(cleanDescription(d)):'')+'</p>').join('');
 }).join('');
 journal(name,roots['Equipment and abilities'],content,'ability index',{sourcePack:pack,sourceCount:rows.length});
}
for(const [name,pack] of [['Equipment','core-equipment'],['Actions','actions'],['Skills','skills-reference'],['Languages','languages-reference'],['Mounts and vehicles','mounts-vehicles']]){
 const rows=read(pack).filter(d=>!d.system?.referenceOnly&&d.type!=='reference'&&!d.flags?.crichtonis?.progressionReferenceOnly);
 const folder=name==='Languages'?roots['Time, language and travel']:roots['Equipment and abilities'];
 const groups=new Map();for(const d of rows){const k=d.system?.category||d.type||'Reference';(groups.get(k)||groups.set(k,[]).get(k)).push(d);}
 journal(name,folder,para('Consult the linked records for the current rules and choices.')+[...groups.entries()].map(([n,a])=>head(n)+list(a.map(d=>link(pack,d.pages?'JournalEntry':'Item',d)))).join(''),'source index',{sourcePack:pack,sourceCount:rows.length});
}
journal('Tracking Time in the New World',roots['Time, language and travel'],"<p>There are many among the peoples of the New World who have little need to know the day of the year. To them, the passing of the seasons, the coming of the rains, or the movement of the herds is of far greater importance. Those who make their living carrying goods between settlements, however, have found it necessary to establish a common means of accounting for the passage of time.</p><p>While many societies maintain calendars of their own, the one most commonly encountered by those traveling the trade routes is the merchant&#x27;s calendar, whose months are known as the Tallies of Trade.</p><h2>The Tallies of Trade</h2><p>The merchant&#x27;s year is made up of 341 days, each consisting of twenty-five hours, divided amongst twelve tallies of varying lengths. An hour is divided into sixty minutes, each consisting of sixty seconds.</p><p>The year begins with Wun-Struk, a period of seven days beginning upon the anniversary of Starfall. Among the Trade Tribes, this is traditionally a time in which the previous year&#x27;s accounts are settled, old debts are struck from the ledgers, and preparations are made for the year ahead.</p><table><thead><tr><th>Tally</th><th>Days</th><th>Trade Talk</th><th>Meaning</th><th>Glyph</th></tr></thead><tbody><tr><td>First</td><td>7</td><td>Wun-Struk</td><td>One-Stroke / First-Mark</td><td>|</td></tr><tr><td>Second</td><td>30</td><td>Tal</td><td>Tally</td><td>||</td></tr><tr><td>Third</td><td>31</td><td>Pak</td><td>Pack</td><td>⊠</td></tr><tr><td>Fourth</td><td>30</td><td>Trak</td><td>Track</td><td>≡</td></tr><tr><td>Fifth</td><td>31</td><td>Bart</td><td>Barter</td><td>⇄</td></tr><tr><td>Sixth</td><td>31</td><td>Mezh</td><td>Measure</td><td>⊢</td></tr><tr><td>Seventh</td><td>30</td><td>Bal</td><td>Balance</td><td>⊥</td></tr><tr><td>Eighth</td><td>31</td><td>Hohd</td><td>Hold</td><td>⊔</td></tr><tr><td>Ninth</td><td>30</td><td>Boun</td><td>Bound</td><td>⊡</td></tr><tr><td>Tenth</td><td>31</td><td>Kloz</td><td>Close</td><td>✕</td></tr><tr><td>Eleventh</td><td>31</td><td>Klef</td><td>Cleft</td><td>⋎</td></tr><tr><td>Twelfth</td><td>28</td><td>Naught (Klear)</td><td>Zero / Clear</td><td>∅</td></tr></tbody></table><p>The names of the tallies are largely derived from the practices of those who once established the earliest trade routes between the settlements of the New World.</p><p>Wun-Struk: Often referred to as Starfall Week, these seven days mark the beginning of a new year. It is a time of remembrance, the settling of accounts, and, amongst some peoples, the honoring of those who survived the devastation of Starfall.</p><p>Tal: Merchants take stock of their wares, weigh accumulated scrap, and open their new ledgers.</p><p>Pak: Goods are bundled, crates secured, and beasts of burden prepared for the journeys ahead.</p><p>Trak: Traditionally associated with the movement of caravans between settlements and along the established trade routes.</p><p>Bart: A period of considerable trade, during which merchants seek to exchange the goods acquired during their journeys.</p><p>Mezh: Weights and measures are checked, provisions accounted for, and the supplies of water and fuel assessed.</p><p>Bal: Traditionally a time for merchants to review their accounts, settle outstanding obligations, and determine whether the year&#x27;s endeavors have been profitable.</p><p>Hohd: Surplus goods are placed into storage, and settlements begin securing those resources upon which they will depend in the months ahead.</p><p>Boun: Crates are sealed, stores secured, and preparations made for the closing portion of the merchant&#x27;s year.</p><p>Kloz: The last of the year&#x27;s quotas and deliveries are completed wherever possible.</p><p>Klef: Known amongst merchants as the Split, this tally marks the period in which the accounts of the current year begin to overlap with those of the next.</p><p>Naught: The final clearing of the year&#x27;s accounts in preparation for the anniversary of Starfall. In some settlements, this tally is instead known as Klear.</p><p>These practices are traditions rather than obligations. The peoples of the New World inhabit many different biomes, and the circumstances under which a merchant travels through one region may bear little resemblance to those encountered in another.</p><h2>The Tongues of the Ledger</h2><p>The names of the tallies vary somewhat from settlement to settlement. In the Broken Trade Talk spoken throughout the more remote outposts, it is not uncommon for a trader to refer to a tally by the appearance of its glyph rather than by its proper name. Tal becomes Two-Line, Pak becomes Cross-Box, Klef becomes Fork, and Naught is often referred to simply as Empty.</p><p>Though the more educated holdouts of the Old World may still mark their ledgers in Modern Kings with rigid designations such as M-06, it is Mezh which one is far more apt to hear upon the docks, much to the annoyance of the clerks.</p><p>Where space upon a ledger, cargo manifest, or the side of a crate is scarce, there is little reason to write out a date in its entirety. The year, the glyph of the tally, and the day within that tally are generally sufficient.</p><p>A cargo manifest bearing the marks:</p><p>142 • ⇄ • 19</p><p>would denote the nineteenth day of Bart in the year 142 AS (After Starfall).</p><p>During Klef, the practice of marking both the current and forthcoming year becomes common amongst merchants. A date recorded as 142/143 AS does not signify that a merchant has lost track of the year, but rather that their accounts have begun to extend into the coming one. This practice continues through Naught until the next Wun-Struk begins.</p><h2>The Passage of Time</h2><p>While the Tallies of Trade provide a common means of recording dates, the manner in which time is observed varies considerably throughout the New World. Within the larger settlements, clocks and other remnants of Old World technology may still be maintained. Elsewhere, the position of the sun, the length of shadows, and the changing of the watch are often sufficient.</p><p>For the purposes of play, the WasteMaster should maintain a record of the passage of time where it is relevant to the characters&#x27; actions. The time spent traveling, resting, gathering provisions, recovering from injuries, crafting equipment, or undertaking other lengthy endeavors may have a considerable impact upon the party. When a rule specifies a duration in hours, that duration should be observed as written. A period of twenty-four hours is therefore distinct from a full day of twenty-five hours. Where rules refer to the passage of a day, they refer to the twenty-five-hour day of the New World.</p><p>The WasteMaster need not account for every passing minute during play. Time should be tracked with sufficient accuracy to determine when the consequences of the characters&#x27; actions become relevant, without unnecessarily interrupting the narrative.</p><p>Return to @UUID[Compendium.crichtonis.crichtonis-core-play-reference.JournalEntry.3de51c5aaa8c2001]{Core play reference — start here}.</p>",'calendar');
// Core procedures, not development notes. Numerical statements match the
// existing coin/check and combat contracts; links point to published references.
const ruleRows=read('rules-reference');
const ruleLinks=names=>list(names.map(n=>{
 const d=ruleRows.find(x=>x.name===n);if(!d)throw Error('Missing rule reference '+n);return link('rules-reference','JournalEntry',d);
}));
journal('Coin checks and contested actions',roots['Rules at the table'],
 para('The WasteMaster calls for a check when the outcome is uncertain or meaningful. Choose the relevant attribute, difficulty and applicable skill. If the attribute exceeds the difficulty, an uncontested ordinary check succeeds automatically unless a special rule applies. Otherwise flip a number of coins equal to the effective attribute. Heads are successes; relevant skill ranks are automatic successes. In the core half-difficulty mode, the target is half the difficulty rounded down, with a minimum of one for positive difficulty.')+
 para('Compare successes for a contested action; resolve ties and special cases according to the feature or encounter rules.')+ruleLinks(['How to Play and Coin Flip Checks','Attribute Meanings','Skill Reference','Contested Actions']),'procedure');
journal('Combat, defenses and limb health',roots['Rules at the table'],
 para('Determine position, range, cover and threats before initiative. Initiative uses effective Precision plus heads from the initiative flip and explicit bonuses; it is established once per encounter. In turn, check triggered effects, movement, actions and reactions. Ordinary attacks require at least one success. A called shot has an additional success threshold; it does not spend successes. Defenders can use valid dodge, block, cover and other permitted defenses.')+
 para('Apply damage to the appropriate body location. Standard humanoid baseline health is head 5, torso 10, each arm and each leg 6, each hand and each foot 3; extremities are independent tracks. Confirm creature-specific anatomy with the WasteMaster. Check wounds, conditions, equipment damage and dying after resolving harm.')+ruleLinks(['Combat Reference','Health, Damage, and Illnesses','Area Templates and Multi-Target Effects']),'procedure');
journal('Conditions, recovery and survival',roots['Rules at the table'],
 para('Track conditions, exposure, ration and water needs, and qualifying recovery. Treat the actual cause of a condition; the passage of a day alone does not guarantee recovery. Confirm elapsed time, treatment and rest with the WasteMaster.')+
 ruleLinks(['Health, Damage, and Illnesses','Condition Clocks','Daily Survival and Rest Upkeep'])+head('Conditions')+list(read('conditions').map(d=>link('conditions','Item',d))),'procedure');
journal('Currency and trade',roots['Equipment and abilities'],
 para('The New World values what its peoples can carry, use and trade. Consult the listed currencies and agree on the terms of any barter or purchase.')+list(read('economy-reference').filter(d=>d.name!=='Vendor Stock Generation Tables').map(d=>link('economy-reference','JournalEntry',d))),'source index');
journal('Places of the New World',roots['World and faith'],para('The following gazetteer entries are the existing setting references. Ask the WasteMaster which places and rumors are known to your character.')+list(read('gazetteer').filter(d=>!/^Example settlement/i.test(d.name)&&!['Oath Sworn of the Great Truth','The Kingdom of Johan','The Trade Tribes'].includes(d.name)).map(d=>link('gazetteer','JournalEntry',d))),'source index');
journal('Faiths and pantheons',roots['World and faith'],para('These are the existing pantheon references. Your character’s faith and knowledge determine which beliefs are familiar; the WasteMaster decides what is known in-world.')+list(read('pantheons').map(d=>link('pantheons','JournalEntry',d))),'source index');
const start=journal('Core play reference — start here',roots['Start here'],para('Choose peoples, society, occupation and background from the creation references. Look up equipment, abilities, skills, language and the calendar as needed. Journals are navigation and rules-reference aids; the linked records remain the game data.')+head('Character creation')+list(docs.filter(d=>['species index','occupation index','society index','background index'].includes(d.flags.crichtonis.category)).map(jl))+head('At the table')+list(docs.filter(d=>['source index','ability index','calendar','procedure'].includes(d.flags.crichtonis.category)).map(jl)),'index');
for(const d of docs)if(d!==start)d.pages[0].text.content+='<p>Return to '+jl(start)+'.</p>';
write(path.join(src,pl+'.json'),docs);write(path.join(foldersDir,pl+'.json'),pf.rows);
console.log('Core libraries:',lore.length,'lore entries,',lf.rows.length,'lore folders;',docs.length,'player entries,',pf.rows.length,'player folders.');

await import("./enrich-core-content.mjs");
