import {itemDenied} from './comet-integrity.mjs';

// D65 — only the explicitly authorized numeric values; no inferred permanent grants.
export const MUSCLE={Bulky:1,'Enhanced Musculature':2,Hulking:3};
export const DERMAL={Callus:1,'Dermal Plates':1,'Hardened Carapace':2};
export const eligibleMutation=i=>i?.type==='mutation'&&!itemDenied(i);
export function approvedMusclePower(items){return Math.max(0,...Array.from(items??[]).filter(eligibleMutation).map(i=>MUSCLE[i.name]??0));}
export function dermalReduction(items,limb,{eligiblePhysical=false,confirmedLocations=[]}={}){
 if(!eligiblePhysical)return 0;
 return Math.max(0,...Array.from(items??[]).filter(eligibleMutation).map(i=>{
  if(i.name==='Dermal Plates')return limb==='torso'||confirmedLocations.includes('forearm:'+limb)?1:0;
  return confirmedLocations.includes(i.name+':'+limb)?DERMAL[i.name]??0:0;
 }));
}
