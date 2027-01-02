import {affinityIdentity} from './comet-v35-effects.mjs';
import {activeWM,serialFor} from './comet-integrity.mjs';
import {sameActor,actorKey} from './comet-token-instances.mjs';
import {CrichtonisConditionEngine} from './condition-engine.mjs';
// Explicit source mappings only. Numbers are exclusive round boundaries;
// an end-of-next-round effect expires as the following round begins.
// Environmental dispersal, treatment, concentration and other early endings stay WM-managed.
const RULES=Object.freeze({
 'fluorine.standard.3':[['crichtonis.blinded',2]],
 'neon.standard.3':[['crichtonis.blinded',2]],
 'iodine.standard.1':[['crichtonis.obscured-by-smoke',2]],
 'iodine.standard.2':[['crichtonis.obscured-by-smoke',3]],
 'iodine.standard.3':[['crichtonis.obscured-by-smoke',3]],
 'selenium.standard.2':[['crichtonis.in-darkness',3]],
 'selenium.standard.3':[['crichtonis.in-darkness',3]],
 'arsenic.standard.3':[['crichtonis.poisoned',null]],
 'phosphorous.standard.3':[['crichtonis.on-fire',null]],
 'silicon.standard.3':[['crichtonis.electrocuted',null]],
 'tellurium.standard.3':[['crichtonis.frostbite',null]],
 'tellurium.cryomancy.3':[['crichtonis.paralyzed',2],['crichtonis.frostbite',null]],
 'silicon.electrokinesis.3':[['crichtonis.electrocuted',null]],
 'phosphorous.pyrokinetics.2':[['crichtonis.on-fire',null]],
 'phosphorous.pyrokinetics.3':[['crichtonis.on-fire',null]]
});
export function affinityConditionOptions(item){
 if(item?.type!=='toilerAffinity'||item.system?.affinity?.parentRecord!==true)return [];
 const key=affinityIdentity(item).replace(/^v35\.toiler\./,'')+'.'+Number(item.system.affinity.currentTier);
 return (RULES[key]??[]).map(([status,rounds])=>({status,rounds}));
}
export function affinityExpiry(option,combat){
 if(option?.rounds===null)return null;
 if(!Number.isSafeInteger(option?.rounds)||option.rounds<1||!combat?.started||!combat.id||!Number.isSafeInteger(combat.round)||combat.round<1)throw Error('A started encounter and valid round are required for timed conditions.');
 return {encounter:combat.id,expiresRound:combat.round+option.rounds};
}
export function affinityExpired(expiry,combat,ended=false){
 return !!expiry&&expiry.encounter===combat?.id&&Number.isSafeInteger(expiry.expiresRound)&&(ended||Number.isSafeInteger(combat.round)&&combat.round>=expiry.expiresRound);
}
export async function applyAffinityCondition(actor,target,item,option,receipt,combat){
 if(!activeWM()||!actor||!target||!receipt||!affinityConditionOptions(item).some(x=>x.status===option?.status&&x.rounds===option?.rounds))throw Error('Invalid affinity condition source.');
 const expiry=affinityExpiry(option,combat);
 if(expiry&&(!Array.from(combat.combatants??[]).some(c=>sameActor(c.actor,target))||game.combat?.id!==combat.id||game.combat?.round!==combat.round))throw Error('Timed condition requires the exact target in the current encounter round.');
 const source=item.name+' ['+receipt+']';
 return CrichtonisConditionEngine.apply(target,option.status,{source,origin:item.uuid,noClock:!!expiry,flags:{cometAffinityReceipt:receipt,...(expiry?{cometAffinityExpiry:{...expiry,sourceUuid:item.uuid}}:{})}});
}
export async function expireAffinityConditions(combat,{ended=false}={}){
 if(!activeWM()||!combat?.id)return;
 const actors=[...Array.from(game.actors??[]),...Array.from(combat.scene?.tokens??[],t=>t.actor),...Array.from(combat.combatants??[],c=>c.actor)].filter(Boolean);
 const unique=new Map(actors.map(a=>[actorKey(a),a]));
 for(const [id,actor] of unique){
  if(!actor.effects?.some(e=>affinityExpired(e.flags?.crichtonis?.cometAffinityExpiry,combat,ended)))continue;
  await serialFor('affinity-expiry:'+id,async()=>{
   if(!activeWM())return;
   for(const effect of Array.from(actor.effects??[])){
    if(effect.flags?.crichtonis?.cometAffinityReceipt&&effect.flags?.crichtonis?.coreStatus&&affinityExpired(effect.flags.crichtonis.cometAffinityExpiry,combat,ended))await CrichtonisConditionEngine.removeInstance(actor,effect.id);
   }
  });
 }
}
