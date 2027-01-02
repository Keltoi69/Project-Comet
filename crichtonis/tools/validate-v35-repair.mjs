import assert from 'node:assert/strict';
import fs from 'node:fs';
import {affinityIdentity,exactDamageProfile,ELEMENTS,SPECIAL_MANIFESTATIONS} from '../module/services/comet-v35-effects.mjs';
import {ABILITY_PROFILES} from '../module/data/comet-profile-catalog.mjs';
const read=name=>JSON.parse(fs.readFileSync('compendium-source/'+name+'.json','utf8'));
const docs=read('toiler-affinities'),parents=docs.filter(d=>d.system.affinity?.parentRecord),archived=docs.filter(d=>d.system.referenceOnly);
assert.equal(docs.length,310);assert.equal(parents.length,108);assert.equal(archived.length,202);
assert.equal(new Set(docs.map(d=>d._id)).size,310);
const families=new Map();
for(const d of parents){const s=d.system,a=s.affinity,k=affinityIdentity(d);
 assert.equal(k,a.familyKey);assert.ok(k);assert.ok(a.sourceEffect);assert.ok(s.description.includes('Core v3.5'));
 assert.equal(s.gemSlots,0);assert.equal(s.embeddedGems.length,0);assert.equal(a.powerLevel,a.currentTier||.5);assert.equal(a.corruption,a.currentTier||.5);assert.equal(a.usesPerDay,a.currentTier?4-a.currentTier:0);
 assert.equal(s.creationSearchable,a.currentTier===1);
 assert.equal(a.linkedGemItemId,'');assert.equal(Object.keys(a.modeProfiles).length,a.currentTier?2:0);
 for(const p of Object.values(a.modeProfiles))assert.ok(archived.some(d=>d._id===p.reference));
 assert.equal(ABILITY_PROFILES[d.flags.crichtonis.cometProfileId].name,d.name);
 const row=families.get(k)??[];row.push(a.currentTier);families.set(k,row);
}
assert.equal(families.size,ELEMENTS.length+Object.keys(SPECIAL_MANIFESTATIONS).length);
for(const v of families.values())assert.deepEqual(v.sort(),[0,1,2,3]);
const aug=read('augmentations'),map=new Map(aug.map(d=>[d._id,d])),drafts=aug.filter(d=>d.flags?.crichtonis?.v35UpgradeDraft);
assert.equal(aug.length,69);assert.equal(drafts.length,7);let edges=0;
for(const d of aug)for(const id of d.system.progression?.successorIds??[]){const target=map.get(id);assert.ok(target,d.name);assert.equal(target.system.progression.currentTier,d.system.progression.currentTier+1);assert.ok(target.system.progression.predecessorIds.includes(d._id));edges++;}
assert.equal(edges,43);
for(const d of drafts){assert.equal(d.system.creationSearchable,false);assert.equal(d.system.installed,false);assert.equal(d.system.linkedAbility.creates,false);assert.equal(d.system.gemSlots,0);assert.ok(d.system.progression.predecessorIds.length);assert.equal(ABILITY_PROFILES[d.flags.crichtonis.cometProfileId].name,d.name);}
console.log('PASS: 108 parent tiers, 202 archived expression IDs, 27 unique lineages, 162 exact references, 43 reciprocal upgrade edges, 7 approved upgrades.');
