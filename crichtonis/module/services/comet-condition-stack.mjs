// D41–43. Only confirmed source metadata supplies deltas; individual instances remain intact.
export const CONDITION_GROUPS=Object.freeze({
 'crichtonis.blinded':'visibility','crichtonis.in-darkness':'visibility','crichtonis.obscured-by-smoke':'visibility',
 'crichtonis.concussed':'head-injury','crichtonis.head-trauma':'head-injury'
});
export function groupStatus(id){return CONDITION_GROUPS[id]??id;}
export function strongestConditionContributions(effects,keys){
 const best=new Map();
 for(const eff of effects??[]){
  const f=eff.flags?.crichtonis??{},m=f.modifiers??{};
  if(eff.disabled||eff.isSuppressed||eff.active===false||!f.coreStatus||!f.statusId||f.wound)continue;
  for(const k of keys){const d=Number(m[k]??0);if(!Number.isFinite(d)||!d)continue;const group=groupStatus(f.statusId)+':'+k+':'+Math.sign(d);
   const old=best.get(group);if(!old||Math.abs(d)>Math.abs(old.value))best.set(group,{effect:eff,key:k,value:d});
  }
 }
 return [...best.values()];
}
export function projectedConditionChanges(effects){
 const map=new Map();
 for(const e of effects??[])if(e.flags?.crichtonis?.coreStatus&&!e.flags.crichtonis.wound)map.set(e.id,[]);
 for(const {effect,key,value} of strongestConditionContributions(effects,['mind','power','resistance','precision','tact'])){
  map.get(effect.id)?.push({key:'system.attributes.'+key,type:'add',phase:'initial',value:String(value),priority:20});
 }
 return map;
}
export function conditionSpeedFromEffects(effects){
 return strongestConditionContributions(effects,['speedPenalty']).filter(x=>x.effect.flags.crichtonis.statusId!=='crichtonis.overburdened').reduce((n,x)=>n+Math.abs(x.value),0);
}
