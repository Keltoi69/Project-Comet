import fs from 'fs';
const read=p=>fs.readFileSync(p,'utf8');
const json=p=>JSON.parse(read(p));
const errors=[];
const itemEffect=read('module/services/item-effect-service.mjs');
for(const token of ['passiveEffects','activationEffects','syncActor','applyActivationEffects','ActiveEffect']) if(!itemEffect.includes(token)) errors.push('item effect service missing '+token);
const movement=read('module/services/movement-service.mjs');
for(const token of ['conditionSpeedPenalty','stockRole','service']) if(!movement.includes(token)) errors.push('movement/item weight missing '+token);
const cond=read('module/services/condition-engine.mjs');
for(const token of ['system.movement.conditionPenalty','targetLimb','crichtonis.dying']) if(!cond.includes(token)) errors.push('condition engine missing '+token);
const conditions=json('compendium-source/conditions.json');
for(const id of ['crichtonis.dying','crichtonis.on-fire','crichtonis.bleeding','crichtonis.poisoned','crichtonis.stunned','crichtonis.paralyzed']){ const d=conditions.find(c=>c.system?.statusId===id); if(!d) errors.push('missing condition '+id); else if(!d.system?.passiveEffects || !d.system?.activationEffects) errors.push('condition missing effect payload '+id); }
if(errors.length){ console.error(errors.join('\n')); process.exit(1); }
console.log('validate-effects passed');
