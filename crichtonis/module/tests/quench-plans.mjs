import {QuenchBlockedError} from './quench-guard.mjs';
const supplementPlans={
 'gear-only':['crichtonis-gear-box','gearPacks','profiles-gear'],
 'lights-only':['crichtonis-lights-in-the-deep','lightsPacks','profiles-lights','mapDraftsLights'],
 'pit-only':['crichtonis-pit-of-perdition','pitPacks','profiles-pit','mapDraftsPit']
};
const choices=['full','base-only','appearance-only','defeat-only','v3-origins-only','review-hotfix-only','core-reference-only','map-drafts-only','canon-v35-only','canon-repair-only','development40-only','development39-only','development38-only','development37-only','development36-only','development35-only','development34-only','development32-only','development31-only','development30-only','development29-only','legacy',...Object.keys(supplementPlans)];
export function selectPlan(plan,all,registered=[]){
 if(!choices.includes(plan))throw Error('Choose '+choices.join(', ')+'.');
 const optional=new Set(Object.values(supplementPlans).flatMap(r=>r.slice(1))),suffix=x=>x.split('.').at(-1);
 if(plan==='canon-repair-only')return all.filter(x=>['canonRepair','canonSustained','canonNativeGrowth','canonCR5','canonMaturityNative','canonNpcMaturity','canonGeometry','canonTimedConditions'].includes(suffix(x)));
 if(plan==='canon-v35-only')return all.filter(x=>suffix(x)==='canonV35');
 if(plan==='development40-only')return all.filter(x=>suffix(x)==='development40');
 if(plan==='development39-only')return all.filter(x=>suffix(x)==='development39');
 if(plan==='development38-only')return all.filter(x=>suffix(x)==='development38');
 if(plan==='development37-only')return all.filter(x=>suffix(x)==='development37');
 if(plan==='development36-only')return all.filter(x=>suffix(x)==='development36');
 if(plan==='development35-only')return all.filter(x=>suffix(x)==='development35');
 if(plan==='development34-only')return all.filter(x=>suffix(x)==='development34');
 if(plan==='development32-only')return all.filter(x=>suffix(x)==='development32');
 if(plan==='development31-only')return all.filter(x=>suffix(x)==='development31');
 if(plan==='development30-only')return all.filter(x=>suffix(x)==='development30');
 if(plan==='development29-only')return all.filter(x=>suffix(x)==='development29');
 if(plan==='map-drafts-only')return all.filter(x=>suffix(x)==='mapDrafts');
 if(plan==='appearance-only')return all.filter(x=>suffix(x)==='appearance');
 if(plan==='defeat-only')return all.filter(x=>suffix(x)==='defeatStatus');
 if(plan==='v3-origins-only')return all.filter(x=>suffix(x)==='v3Origins');
 if(plan==='core-reference-only')return all.filter(x=>suffix(x)==='coreReference');
 if(plan==='review-hotfix-only')return all.filter(x=>suffix(x)==='reviewHotfix');
 if(plan==='legacy')return registered.filter(x=>!x.startsWith('crichtonis.comet.'));
 return all.filter(x=>plan==='full'?!x.endsWith('.baseOnly'):plan==='base-only'?!optional.has(suffix(x)):supplementPlans[plan].slice(1).includes(suffix(x)));
}
export function validatePlanModules(plan,isActive){
 if(!choices.includes(plan))throw Error('Unsupported Quench plan.');
 if(['legacy','appearance-only','defeat-only','v3-origins-only','review-hotfix-only','core-reference-only','map-drafts-only','canon-v35-only','canon-repair-only','development40-only','development39-only','development38-only','development37-only','development36-only','development35-only','development34-only','development32-only','development31-only','development30-only','development29-only'].includes(plan))return;
 const active=Object.values(supplementPlans).map(r=>r[0]).filter(isActive);
 const expected=plan==='full'?Object.values(supplementPlans).map(r=>r[0]):plan==='base-only'?[]:[supplementPlans[plan][0]];
 if(active.length!==expected.length||expected.some(id=>!active.includes(id)))throw new QuenchBlockedError('For '+plan+', enable exactly: '+(expected.join(', ')||'no Comet supplements')+'. Active: '+(active.join(', ')||'none')+'.','DEPENDENCY');
}
