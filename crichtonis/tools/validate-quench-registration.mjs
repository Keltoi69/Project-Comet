// Node-only registration contract and pure-case execution. Does not emulate native Foundry documents.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const hooks=new Map();
globalThis.Hooks={on(){},once(name,cb){const arr=hooks.get(name)??[];arr.push(cb);hooks.set(name,arr);}};
const {armQuench,disarmQuench,assertQuenchArmed,QUENCH_CONFIRMATION}=await import('../module/tests/quench-guard.mjs');
const user={id:'wm',isGM:true,role:4,active:true};
globalThis.game={ready:true,world:{id:'campaign'},user,users:[user]};
assert.throws(()=>armQuench(QUENCH_CONFIRMATION),/disposable world/);
game.world.id='comet-quench-offline';
assert.throws(()=>armQuench(''),/arming phrase/);
assert.doesNotThrow(()=>armQuench(QUENCH_CONFIRMATION));
game.actors=new Map([['real',{id:'real',name:'Existing actor'}]]);
game.users.push({id:'other',active:true});assert.throws(()=>assertQuenchArmed(),/not empty|Disconnect/);
game.users.pop();game.actors.clear();
assert.throws(()=>assertQuenchArmed(),/arm/);armQuench(QUENCH_CONFIRMATION);
for(const f of ['combat','transactions','content','wm','calendar','appearance','v3-origins','review-hotfix','core-reference','map-drafts','development29','development30','development31','development32','development34','development35','development36','development37','development38','development39','development40','canon-v35'])await import('../module/tests/quench-comet-'+f+'.mjs');
const {quenchInventory}=await import('../module/tests/quench-fixtures.mjs');
const registrations=new Map();
const q={registerBatch(id,fn,opts){assert(!registrations.has(id));assert.equal(opts.preSelected,false);const tests=[];const context={describe(_t,f){f.call({timeout(){}})},it(name,fn){tests.push({name,fn})},before(){},after(){}};fn(context);registrations.set(id,tests)}};
for(const cb of hooks.get('quenchReady'))cb(q);
for(const cb of hooks.get('quenchReady'))cb(q); // no duplicate registration
let pure=0,total=0;const errors=[];
for(const b of quenchInventory){const tests=registrations.get(b.id);assert(tests);assert.deepEqual(tests.map(t=>t.name),b.cases.map(t=>t.name));total+=tests.length;
 for(const [i,c] of b.cases.entries())if(c.kind==='pure'){try{await tests[i].fn.call({});console.log('PASS pure:',c.name);pure++;}catch(e){errors.push([b.id,c.name,e.message]);}}
}
disarmQuench();assert.throws(()=>assertQuenchArmed(),/arm/);
assert.equal(registrations.size,quenchInventory.length);
const {selectPlan,validatePlanModules}=await import('../module/tests/quench-plans.mjs');
const ids=quenchInventory.map(b=>b.id);
assert.deepEqual(selectPlan('development31-only',ids),['crichtonis.comet.development31']);
assert.deepEqual(selectPlan('development32-only',ids),['crichtonis.comet.development32']);
assert.deepEqual(selectPlan('development40-only',ids),['crichtonis.comet.development40']);
assert.deepEqual(selectPlan('development39-only',ids),['crichtonis.comet.development39']);
assert.deepEqual(selectPlan('development38-only',ids),['crichtonis.comet.development38']);
assert.deepEqual(selectPlan('development37-only',ids),['crichtonis.comet.development37']);
assert.deepEqual(selectPlan('development36-only',ids),['crichtonis.comet.development36']);
assert.deepEqual(selectPlan('development35-only',ids),['crichtonis.comet.development35']);
assert.deepEqual(selectPlan('development34-only',ids),['crichtonis.comet.development34']);
assert.deepEqual(selectPlan('development30-only',ids),['crichtonis.comet.development30']);
assert.deepEqual(selectPlan('core-reference-only',ids),['crichtonis.comet.coreReference']);
assert.deepEqual(selectPlan('v3-origins-only',ids),['crichtonis.comet.v3Origins']);
assert.deepEqual(selectPlan('review-hotfix-only',ids),['crichtonis.comet.reviewHotfix']);
assert.deepEqual(selectPlan('appearance-only',ids),['crichtonis.comet.appearance']);
assert.deepEqual(selectPlan('defeat-only',ids),['crichtonis.comet.defeatStatus']);
assert.doesNotThrow(()=>validatePlanModules('defeat-only',()=>true));
assert(selectPlan('base-only',ids).includes('crichtonis.comet.appearance'));
assert(selectPlan('full',ids).includes('crichtonis.comet.appearance'));
assert(selectPlan('base-only',ids).includes('crichtonis.comet.defeatStatus'));
assert(selectPlan('full',ids).includes('crichtonis.comet.defeatStatus'));
assert.doesNotThrow(()=>validatePlanModules('appearance-only',()=>true));
fs.writeFileSync(process.env.COMET_QUENCH_INVENTORY||'docs/quench-suite-inventory.json',JSON.stringify({batches:quenchInventory,totals:{batches:quenchInventory.length,cases:total,purePassed:pure,nativeNotRun:total-pure},errors},null,2)+'\n');
console.log('Registered',registrations.size,'new batches;',total,'cases;',pure,'pure passed;',errors.length,'pure failed; native/read cases NOT RUN');
if(errors.length){console.error(errors);process.exitCode=1}
