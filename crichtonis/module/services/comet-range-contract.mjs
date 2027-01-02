/** Review-stage range contract. No proposed range bands are active by default.
 * Units are feet; scene conversion and exact token references are supplied by a Foundry adapter.
 * The contract will never grant a hit, alter a roll, or spend a resource. */
const BANDS=new Set(['reach','close','short','medium','long','extreme']);
const numeric=/^(\d+(?:\.\d+)?)\s*(ft|foot|feet)$/i;
export function compileRange(raw,{bandEnds={},exactSourceVerified=false}={}){
 const label=String(raw??'').trim();
 const norm=label.toLowerCase();
 if(norm==='self')return {mode:'self',label};
 if(['touch','melee','reach'].includes(norm))return {mode:'contact',label,maximum:typeof bandEnds.reach==='number'&&Number.isFinite(bandEnds.reach)&&bandEnds.reach>0?bandEnds.reach:null};
 if(BANDS.has(norm)){const end=bandEnds[norm];return {mode:'band',label,maximum:typeof end==='number'&&Number.isFinite(end)&&end>0?end:null};}
 const m=label.match(numeric);if(m&&Number(m[1])>0&&exactSourceVerified)return {mode:'fixed',label,maximum:Number(m[1])};
 return {mode:'wm',label:label||'Unspecified'};
}
export function sceneFeet(distance,unit){
 if(!Number.isFinite(distance)||distance<0)return null;
 if(/^(ft|feet|foot)$/i.test(unit?.trim()))return distance;
 if(/^(m|meters?|metres?)$/i.test(unit?.trim()))return distance/0.3048;
 return null;
}
export function validateDirect({source,target,range,activeScene,wmConfirmation=null,practice=false}={}){
 if(practice)return !target?{status:'practice',mutates:false}:{status:'blocked',reason:'Practice cannot have a live target.'};
 if(!source?.uuid||!target?.uuid)return {status:'blocked',reason:'Select the exact attacker and target token.'};
 if(source.uuid===target.uuid&&range?.mode!=='self')return {status:'blocked',reason:'Self is not an ordinary attack target.'};
 if(source.scene!==activeScene||target.scene!==activeScene)return {status:'blocked',reason:'Target and attacker must belong to the active scene.'};
 if(range?.mode==='self')return source.uuid===target.uuid?{status:'eligible'}:{status:'blocked',reason:'This is a self-only effect.'};
 // Full cover handled by shared cover service, including explicit exceptional attack.
 const confirmed=wmConfirmation?.sourceUuid===source.uuid&&wmConfirmation?.targetUuid===target.uuid&&wmConfirmation?.scene===activeScene&&typeof wmConfirmation?.reason==='string'&&wmConfirmation.reason.trim();
 if(target.fullCover&&!(confirmed&&wmConfirmation.explicitException===true))return {status:'blocked',reason:'Full cover prevents ordinary direct targeting.'};
 if(source.level!==target.level||source.elevation!==target.elevation||target.lineOfEffect!==true){
  return confirmed&&wmConfirmation.explicitException===true?{status:'eligible',override:true}:{status:'wm',reason:'Confirm level, elevation and line of effect.'};
 }
 const d=target.distanceFt;
 if(!Number.isFinite(d)||d<0)return {status:'wm',reason:'No verified tactical distance.'};
 if(range?.mode==='contact'&&target.contact!==true&&!confirmed)return {status:'wm',reason:'Confirm actual physical reach and anatomy.'};
 const max=range?.maximum;
 if(Number.isFinite(max)&&max>0&&d>max)return confirmed&&wmConfirmation.explicitException===true?{status:'eligible',override:true,distance:d}:{status:'blocked',reason:'Beyond verified range.',distance:d,maximum:max};
 if(!Number.isFinite(max)&&!confirmed)return {status:'wm',reason:'WM confirms maximum distance / actual reach before committing.',distance:d};
 if(!Number.isFinite(max)&&(!(Number.isFinite(wmConfirmation.maximum)&&wmConfirmation.maximum>=0)||d>wmConfirmation.maximum))return {status:'blocked',reason:'Measured range exceeds or lacks WM-confirmed maximum.'};
 return {status:'eligible',distance:d,maximum:max??wmConfirmation.maximum,override:!!confirmed};
}
export function selectTargets(tokens,{mode='single',sourceUuid,eligibleIds}={}){
 const ids=Array.from(new Set((tokens??[]).map(t=>t?.uuid).filter(Boolean)));
 if(mode==='self')return sourceUuid?[sourceUuid]:[];
 if(mode==='single')return ids.length===1?ids:[];
 if(mode==='area'){
  // Candidate list is computed from authoritative geometry; a manual selection cannot expand it.
  if(!Array.isArray(eligibleIds))return [];
  const valid=new Set(eligibleIds);
  return ids.length?ids.every(x=>valid.has(x))?ids:[]:[...valid];
 }
 return [];
}
