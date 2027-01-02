// A defense card is a one-shot transaction. The last persisted phase explains
// what MAY have happened after a failure, not authority to repeat it.
export const DEFENSE_PHASES=['reserved','defense-started','defense-completed','damage-started','damage-completed','condition-started','condition-completed','card-started','card-completed','committed'];
export function defenseReceipt(data,{defense,userId,now=Date.now()}){
 if(!data?.pendingDefense||data.resolvingDefense||data.defenseReceipt)throw Error('Defense is not a fresh pending card.');
 return {version:1,state:'in-progress',phase:'reserved',by:userId,at:now,defense};
}
export function advanceDefenseReceipt(r,phase,extra={}){
 if(r.state!=='in-progress'||!DEFENSE_PHASES.includes(r.phase)||!DEFENSE_PHASES.includes(phase)||DEFENSE_PHASES.indexOf(phase)!==DEFENSE_PHASES.indexOf(r.phase)+1)throw Error('Invalid defense receipt transition.');
 return {...r,...extra,phase,state:phase==='committed'?'committed':'in-progress'};
}
export function interruptedDefense(data){const r=data?.defenseReceipt;return !!(data?.resolvingDefense||r&&['in-progress','needs-reconciliation'].includes(r.state));}
export function reconcileDefenseReceipt(data,{note,userId,now=Date.now()}={}){
 if(!interruptedDefense(data)||!note?.trim()||!userId)throw Error('Provide an explicit WasteMaster reconciliation note for an interrupted card.');
 // Never reset pendingDefense: even a network interruption before the first write is ambiguous.
 return {...(data.defenseReceipt??{version:0,phase:'legacy-unknown'}),state:'reconciled',reconciledBy:userId,reconciledAt:now,reconciliationNote:note.trim()};
}
