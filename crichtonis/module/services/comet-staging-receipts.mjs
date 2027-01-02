// Exact receipt evidence only. Never create/delete documents during reconciliation.
const f=(d,k)=>d?.flags?.crichtonis?.[k]??d?.getFlag?.('crichtonis',k);
export const stagingFingerprint=x=>JSON.stringify(x??null,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export function stagingGroupEvidence(plan,group,tokens,expectedActorId){
 const all=Array.from(tokens??[]),found=all.filter(t=>f(t,'cometStage')?.planId===plan.id&&f(t,'cometStage')?.groupId===group.id);
 const ids=found.map(t=>t.id),recorded=Array.from(group.tokenIds??[]);
 // A retained recorded id with changed/missing identity must never be treated as an empty attempt.
 const alien=recorded.filter(id=>all.some(t=>t.id===id)&&!ids.includes(id));
 if(alien.length)return {state:'blocked',ids,issue:'Recorded token identity changed: '+alien.join(', ')};
 if(!found.length)return {state:'empty',ids:[],issue:''};
 if(!expectedActorId)return {state:'blocked',ids,issue:'Original actor prototype cannot be identified uniquely.'};
 const indices=found.map(t=>f(t,'cometStage')?.index);
 if(found.some(t=>t.actorLink!==false||t.actorId!==expectedActorId||!f(t,'cometInstance')?.id||!t.id)||new Set(ids).size!==ids.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=group.count)||new Set(indices).size!==indices.length)return {state:'blocked',ids,issue:'Token prototype, independent identity or group index differs.'};
 if(found.length!==group.count)return {state:'partial',ids,issue:'Only '+found.length+' of '+group.count+' exact tokens exist. Correct manually; no automatic recreation.'};
 return {state:'complete',ids:found.sort((a,b)=>f(a,'cometStage').index-f(b,'cometStage').index).map(t=>t.id),issue:''};
}
export function stagingHazardEvidence(plan,hazard,regions){
 const all=Array.from(regions??[]),found=all.filter(r=>f(r,'cometHazard')?.planId===plan.id&&f(r,'cometHazard')?.id===hazard.id);
 if(hazard.regionId&&all.some(r=>r.id===hazard.regionId)&&!found.some(r=>r.id===hazard.regionId))return {state:'blocked',ids:found.map(r=>r.id),issue:'Recorded Region identity changed.'};
 if(!found.length)return {state:'empty',ids:[],issue:''};
 if(found.length!==1||!found[0].id)return {state:'blocked',ids:found.map(r=>r.id),issue:'Multiple matching Regions; correct manually.'};
 if(Array.from(found[0].behaviors??[]).length)return {state:'blocked',ids:[found[0].id],issue:'Region has added behaviors; review manually before adoption.'};
 return {state:'complete',ids:[found[0].id],issue:''};
}
export function groupCombatIssue(group,tokens,combatants){
 const rows=Array.from(combatants??[]),ids=Array.from(group.tokenIds??[]);
 if(group.count!==ids.length||new Set(ids).size!==ids.length)return 'Group token count or identity is invalid.';
 for(const id of ids){const t=tokens.find(t=>t.id===id),matches=rows.filter(r=>r.tokenId===id);if(!t||matches.length!==1||matches[0].actorId!==t.actorId||matches[0].initiative==null||!Number.isFinite(matches[0].initiative))return 'Token '+id+' lacks exactly one valid combatant and initiative.';}
 return '';
}
