import {npcProfileIssue} from './comet-npc-profile.mjs';
// A published numerical profile is not inferred from a narrative actor or an absent HP track.
export function combatTargetIssue(actor,limb,{damage=true}={}){
 if(!actor)return '';
 const issue=npcProfileIssue(actor,damage?limb:null);if(issue)return issue;
 if(!damage)return '';
 if(actor.type==='character'&&limb==='handsFeet')return 'Choose the specific hand or foot; combined legacy injury is not a valid new hit location.';
 const limbs=actor.system?.limbs;
 const row=Object.hasOwn(limbs??{},String(limb))?limbs[limb]:null;
 if(!row||!Number.isFinite(Number(row.hp))||!Number.isFinite(Number(row.max))||Number(row.max)<=0)return 'The selected hit location has no confirmed HP track. Choose an existing target location or ask the WasteMaster to adjudicate it.';
 return '';
}

// Numeric actions must validate every participant before spending any action or once-use.
export function combatParticipantsIssue(actor, targets=[], limb='torso', {damage=true}={}){
 if(!actor)return 'Select a numerical acting character or creature.';
 if(combatTargetIssue(actor,limb,{damage:false}))return 'This acting character has no approved numerical profile; the WasteMaster must verify it first.';
 for(const target of targets){
  if(!target)return 'Select an eligible numerical target.';
  const issue=combatTargetIssue(target,limb,{damage});
  if(issue)return issue;
 }
 return '';
}
