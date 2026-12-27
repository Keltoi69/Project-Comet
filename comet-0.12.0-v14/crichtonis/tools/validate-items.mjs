import fs from 'fs';
import path from 'path';
const root=process.cwd();
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const json=p=>JSON.parse(read(p));
const errors=[];
const gemSrc=read('module/services/gem-workbench-service.mjs');
for(const token of ['canDirectlyModifyGemSlots','canHostAcceptSlot','gem-slot-addition','lastSlotAudit']) if(!gemSrc.includes(token)) errors.push('gem workbench missing '+token);
const aliases=json('data/gem-context-aliases.json'); if(!aliases.vehicle||!aliases.robotGolem||!aliases.companionHarness) errors.push('gem context aliases incomplete');
const contexts=new Set(json('data/gem-context-fixtures.json').map(r=>r.context));
for(const c of ['toolUse','vehicleMechSocket','robotGolem','loaderFrameUpgrade','synapsearmGemSocket']) if(!contexts.has(c)) errors.push('fixture missing context '+c);
for(const f of ['core-equipment','mounts-vehicles','mount-modules','gems']) for(const d of json('compendium-source/'+f+'.json')){ const sys=d.system||{}; if(sys.gemHost?.socketable && !(sys.gemHost.contexts||[]).length) errors.push('socketable host missing contexts: '+d.name); if(sys.controlledAsset?.enabled){ const t=sys.controlledAsset.actorTemplate||{}; const n=d.name.toLowerCase(); if(/ferry/.test(n)&&!/water/.test(String(t.subtype))) errors.push('ferry not water vehicle: '+d.name); if(/thunderhorse|motorbike/.test(n)&&Number(t.cargoCapacityValue||0)>250) errors.push('motorbike cargo suspicious: '+d.name); if(/caravan|caravel|ferry/.test(n)&&Number(t.cargoCapacityValue||0)===0&&!t.wmAdjudicatedCapacity) errors.push('large transport lacks cargo/wmAdjudicated: '+d.name); }}
for(const v of json('compendium-source/example-vendors.json')) for(const item of v.items||[]){ const role=item.system?.economy?.stockRole||''; if(/service|repair|surgery|delivery|appraisal|treatment/i.test(item.name) && role!=='service') errors.push('service stock not marked service: '+v.name+' -> '+item.name); }
if(!read('module/services/gem-socket-manager.mjs').includes('coreGemLocked')) errors.push('robot/golem core gem removal guard missing.');
if(!read('templates/item/item-sheet.hbs').includes('gemSlotActionLabel')) errors.push('item sheet must show request/add gem slot label by permission.');
if(errors.length){console.error(errors.join('\n'));process.exit(1);} console.log('validate-items passed');
