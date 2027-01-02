// Exercise the actual choice scorer against the distributable records without
// emulating Foundry documents; native Quench independently checks compiled packs.
import fs from 'node:fs';import assert from 'node:assert/strict';
globalThis.foundry={documents:{Actor:class{}},utils:{deepClone:structuredClone}};
globalThis.game={crichtonis:{data:{}}};globalThis.Hooks={on(){},once(){}};
const {buildChoiceFilter,scoreChoiceMatch,normalizeStructuredGrants}=await import('../module/documents/actor.mjs');
const read=f=>JSON.parse(fs.readFileSync(f));
const rows=read('compendium-source/origins.json');
assert.deepEqual(read('data/origins.json'),rows,'Runtime origin snapshot must equal source.');
const {groupCreationOrigins}=await import('../module/utils/data-loader.mjs');
const origins=groupCreationOrigins(rows,read('data/reference.json'));
const data={origins,parsers:read('data/parsers.json'),reference:{languages:[]},equipment:read('data/equipment.json')};
game.crichtonis.data=data;
const docs=fs.readdirSync('compendium-source').filter(f=>f.endsWith('.json')).flatMap(f=>read('compendium-source/'+f)).filter(x=>x.type&&x.system);
let count=0;
for(const origin of rows){
 for(const choice of origin.system.grants.choices??[]){
  const matches=docs.filter(doc=>scoreChoiceMatch(doc,buildChoiceFilter(choice))>=0);
  assert(matches.length,origin.name+': '+choice.text);
  if(choice.category==='weapon'&&!/natural/i.test(choice.text))assert(matches.every(d=>!d.system.choiceTags?.includes('natural')));
  count++;
 }
}
const grant=n=>normalizeStructuredGrants(Object.values(origins).flat().find(o=>o.name===n),data);
assert.equal(grant('Squamch').stats.tact,1);
assert.equal(grant('Starlight Delver').stats.precision,1);
assert.equal(grant('Starlight Delver').stats.resistance,1);
assert.equal(grant('The Spirited').stats.tact,0);
assert.equal(grant('Toilers').stats.tact,0);
assert.equal(grant('Toilers').choices.filter(c=>c.category==='toilerAffinity').length,1);
assert.equal(grant('Guide').items.find(i=>i.name==='Clean Rations').quantity,5);
assert(!grant('Guide').choices.some(c=>/ration/i.test(c.text)));
assert(grant('Courtier').items.some(i=>i.name==='Artistic Token'));
const choices=(n,category)=>{const c=rows.find(r=>r.name===n).system.grants.choices.find(x=>x.category===category);return docs.filter(d=>scoreChoiceMatch(d,buildChoiceFilter(c))>=0)};
assert.equal(choices('Toilers','toilerAffinity').length,27);
assert(choices('Toilers','toilerAffinity').every(x=>x.system.affinity.parentRecord&&x.system.affinity.currentTier===1));
assert(choices('Commoners','either').some(x=>x.type==='feat'));
assert(choices('Humans','trinket').some(x=>x.name==='Minor Old-World Trinket'));
assert.deepEqual(choices('Jacks','gear').map(x=>x.name.trim()).sort(),['Dust Mask','Rebreather Unit']);
assert.equal(choices('Squamch','weapon').length,6);
assert(choices('Exterminator','weapon').some(x=>x.name==='Longbow'));
assert(!choices('Exterminator','weapon').some(x=>x.name.includes('Natural Weapon')));
console.log('Validated',rows.length,'origins,',count,'structured choice records, source stats, fixed rations, relics, actual carried weapons and exact selector scopes.');
