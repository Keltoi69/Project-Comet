import {readForm} from './comet-form-service.mjs';
import {activeWM,itemDenied} from './comet-integrity.mjs';
import {actorKey} from './comet-token-instances.mjs';
import { CrichtonisWoundService } from './wound-service.mjs';
// D40a, D137a–c and individually approved D137e profiles.
const sizes=['tiny','small','ordinary','large','massive'],forms=['Bite','Body Slam','Claws','Horns/Tusks','Horns or Tusks','Stinger','Tail Swipe','Thorn Spines'];
const f=i=>i?.flags?.crichtonis??{};
export function naturalDamage(power,form,size) {
 if(!Number.isFinite(power)||power<0||!sizes.includes(size)||!forms.includes(form)) throw Error('Unconfirmed natural attack profile.');
 return Math.max(1,Math.max(1,Math.floor(power/3))+(['Tail Swipe','Thorn Spines'].includes(form)?0:1)+({tiny:-1,small:-1,ordinary:0,large:1,massive:2}[size]));
}
export function naturalSnapshot(actor,item){
 const p=f(item).cometNatural;
 return {actor:actorKey(actor),item:item?.id,decision:p?.decision,form:p?.form,size:p?.size,source:f(item).cometProfileId??'',effectivePower:CrichtonisWoundService.effectiveAttribute(actor,'power'),anatomy:f(actor).cometWMProfileReview??f(actor).cometAnatomy??null,limbs:Object.entries(actor?.system?.limbs??{}).map(([k,v])=>[k,v.hp,v.max,!!v.wounded]).sort((a,b)=>a[0].localeCompare(b[0]))};
}
export function naturalEligibilityIssue(actor,item){
 const p=f(item).cometNatural;
 if(!actorKey(actor)||actor?.pack||item?.pack||!item?.id||actor?.items?.get?.(item.id)!==item||itemDenied(item)||item.type!=='weapon')return 'Choose the exact usable owned natural attack.';
 if(!p?.decision||!forms.includes(p.form)||!sizes.includes(p.size))return 'Review this natural attack profile.';
 if(p.form==='Stinger'&&!['D137e-01','D137e-17'].includes(p.decision))return 'The approved +1 stinger form is restricted to D137e-01 and D137e-17.';
 return '';
}
export function naturalApprovalValid(actor,item,approval,power,isGM){
 if(!approval?.by||!isGM(approval.by)||!approval.note?.trim()||!(power>0)||f(item).cometNatural?.decision==='D137e-20')return false;
 return JSON.stringify(approval.snapshot)===JSON.stringify(naturalSnapshot(actor,item));
}
export async function confirmedNaturalDamage(actor,item,{rangeConfirmed=false}={}){
 const p=f(item).cometNatural;if(!p)return undefined;
 const issue=naturalEligibilityIssue(actor,item);if(issue){ui.notifications.warn(issue);return null;}
 const power=CrichtonisWoundService.effectiveAttribute(actor,'power'),snapshot=naturalSnapshot(actor,item);
 const approval=f(item).cometNaturalApproval;
 const isGM=id=>!!game.users?.get?.(id)?.isGM;
 if(!activeWM()){
  if(!naturalApprovalValid(actor,item,approval,power,isGM)){ui.notifications.warn('Active WasteMaster must confirm this exact natural attack and anatomy first.');return null;}
 }else{
  const e=foundry.utils.escapeHTML;
  const v=await readForm(item.name,'<form><p>'+e(p.decision)+' · '+e(p.form)+' · '+e(p.size)+' · effective Power '+e(String(power))+'</p><p>Confirm actual attacking anatomy, size, physical eligibility and one main action. '+(rangeConfirmed?'Range has been checked separately.':'Practice only.')+' No automatic secondary condition.</p>'+(power===0?'<p><strong>Effective Power is zero: explicitly confirm that this action remains physically possible.</strong></p>':'')+(p.decision==='D137e-20'?'<p>Cyber Serpent has no default physical body. Confirm an actual eligible organic/mechanical piercing implement and ordinary size for this specific activation.</p>':'')+'<label>Source / eligibility note<textarea name="note"></textarea></label><label><input type="checkbox" name="confirm"> Confirm the actual anatomy and physical eligibility.</label>'+((power>0&&p.decision!=='D137e-20')?'<label><input type="checkbox" name="remember"> Allow the owner to use this exact attack while this actor, profile and HP tracks remain unchanged.</label>':'')+'</form>',['note','confirm','remember'],'Confirm natural attack');
  if(!v?.confirm||!v.note?.trim())return null;
  if(!activeWM()||naturalEligibilityIssue(actor,item)||JSON.stringify(snapshot)!==JSON.stringify(naturalSnapshot(actor,item))||power!==CrichtonisWoundService.effectiveAttribute(actor,'power')){ui.notifications.warn('Natural attack evidence changed; reopen.');return null;}
  if(v.remember&&power>0&&p.decision!=='D137e-20')await item.setFlag('crichtonis','cometNaturalApproval',{snapshot,by:game.user.id,note:v.note.trim(),at:Date.now()});
 }
 return naturalDamage(power,p.form,p.size);
}
