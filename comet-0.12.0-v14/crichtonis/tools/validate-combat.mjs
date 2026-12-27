import fs from 'fs';
import path from 'path';
const root=process.cwd();
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const json=p=>JSON.parse(read(p));
const errors=[];
const conditionSource=json('compendium-source/conditions.json');
const conditionSrc=read('module/services/condition-engine.mjs');
const ids=[...conditionSrc.matchAll(/'crichtonis\.[a-z0-9-]+':\s*\{/g)].map(m=>m[0].split("'")[1]);
const itemIds=new Set(conditionSource.map(d=>d.system?.statusId).filter(Boolean));
for(const id of ids) if(!itemIds.has(id)) errors.push('condition engine status missing compendium item: '+id);
for(const d of conditionSource){ if(!d.system?.modifiers) errors.push('condition missing modifiers: '+d.name); if(!d.system?.automationMode) errors.push('condition missing automationMode: '+d.name); }
for(const token of ['processTurnConditions','damageOverTime','skipTurn']) if(!conditionSrc.includes(token)) errors.push('condition engine missing '+token);
const combatSrc=read('module/services/combat-service.mjs');
for(const token of ['actorUuid','targetActorUuid','targetTokenUuid','absorbBlockingLayers','processTurnConditions','dyingWorkflow','skipTurnEnforcement']) if(!combatSrc.includes(token)) errors.push('combat service missing '+token);
if(/'system\.combat\.cover':\s*0/.test(combatSrc)) errors.push('combat service should not clear cover automatically when skip turn clears.');
const woundSrc=fs.existsSync(path.join(root,'module/services/wound-service.mjs'))?read('module/services/wound-service.mjs'):'';
for(const token of ['effectiveAttribute','woundPenaltyMap','dynamicWoundPenalty']) if(!woundSrc.includes(token)) errors.push('wound service missing '+token);
const attrs=new Set(['mind','power','resistance','precision','tact']);
for(const f of ['actions','augmentations','toiler-affinities','mutations','psy-powers']) for(const d of json('compendium-source/'+f+'.json')){ const a=d.system?.automation?.rollAttribute||d.system?.combatProfile?.rollAttribute; if((d.system?.automation?.enabled||d.system?.combatProfile?.enabled||d.type==='action') && !attrs.has(String(a||''))) errors.push('automation rollAttribute missing/non-core '+f+': '+d.name+' -> '+a); }
if(errors.length){console.error(errors.join('\n'));process.exit(1);} console.log('validate-combat passed');
