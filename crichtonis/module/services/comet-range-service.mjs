import {compileRange,sceneFeet,validateDirect} from './comet-range-contract.mjs';
import {sameActor} from './comet-token-instances.mjs';
import {CricDialogV2} from '../utils/dialog-v14.mjs';
const M='crichtonis';
export const BAND_PROPOSALS={reach:5,close:15,short:30,medium:60,long:120,extreme:240};
export const SIZE_REACH_PROPOSALS={tiny:2.5,small:5,ordinary:5,large:10,massive:15};
export function registerRangeSettings(){
 game.settings.register(M,'enableRangeBands',{name:'Use tactical range endpoints',hint:'Explicit WM opt-in to editable provisional qualitative bands. Explicit source distances take precedence.',scope:'world',config:true,type:Boolean,default:false});
 game.settings.register(M,'rangeBandEnds',{name:'Range endpoints (feet)',hint:'JSON object keyed reach, close, short, medium, long, extreme.',scope:'world',config:true,type:String,default:JSON.stringify(BAND_PROPOSALS)});
 game.settings.register(M,'sizeReachEnds',{name:'Natural reach by size (feet)',hint:'WM-confirmed editable proposed reach by anatomy size. Only active when range endpoints are enabled.',scope:'world',config:true,type:String,default:JSON.stringify(SIZE_REACH_PROPOSALS)});
}
function rules(key,fallback){try{const x=JSON.parse(game.settings.get(M,key));return Object.fromEntries(Object.keys(fallback).filter(k=>Number.isFinite(x[k])&&x[k]>0&&x[k]<=10000).map(k=>[k,x[k]]))}catch{return {}}}
export function selectedAttackTokens(actor,targetActor=null){
 const targets=Array.from(game.user?.targets??[]);if(targets.length>1)return {error:'Select exactly one target token.'};
 let target=targets[0];
 if(targetActor&&target&&!sameActor(target.actor,targetActor))return {error:'Selected token differs from intended target.'};
 if(!target&&targetActor){const ts=targetActor.getActiveTokens?.()??[];if(ts.length!==1)return {error:'Select the exact defender token.'};target=ts[0]}
 const own=(canvas?.tokens?.controlled??[]).filter(t=>sameActor(t.actor,actor));const all=actor.getActiveTokens?.()??[];
 const source=actor.isToken?actor.token?.object:own.length===1?own[0]:all.length===1?all[0]:null;
 if(!target)return {source,target:null};if(!source)return {error:'Select the exact attacker token.'};
 if(target.visible===false&&!game.user.isGM)return {error:'Target is not visible.'};
 return {source,target};
}
function rangeFor(item){
 const raw=String(item.system?.range||item.system?.activation?.range||item.system?.combatProfile?.rangeTemplate||'').trim();
 const use=game.settings.get(M,'enableRangeBands'),bands=use?rules('rangeBandEnds',BAND_PROPOSALS):{};
 const size=item.flags?.crichtonis?.cometNatural?.size;
 if(use&&size){const r=rules('sizeReachEnds',SIZE_REACH_PROPOSALS)[size];if(r)bands.reach=r}
 const label=raw.match(/^(reach|melee|touch|close|short|medium|long|extreme)\b/i)?.[1]??raw;
 const profile=item.flags?.crichtonis?.cometConfirmedRange;
 if(profile?.confirmed===true&&Number.isFinite(profile.maximum)&&profile.maximum>0)return {mode:'fixed',maximum:profile.maximum,label:raw};
 return compileRange(label,{bandEnds:bands,exactSourceVerified:false});
}
function geom(token,other){
 const t=token.document,o=other.document;
 return {uuid:t.uuid,scene:t.parent?.id,level:t.level?.id??t.level??null,elevation:Number(t.elevation??0)};
}
function preview(source,target,d,limit){
 if(!globalThis.document||!canvas.stage?.worldTransform)return;
 const a=canvas.stage.worldTransform.apply(source.center),b=canvas.stage.worldTransform.apply(target.center);
 const length=Math.hypot(b.x-a.x,b.y-a.y),angle=Math.atan2(b.y-a.y,b.x-a.x);
 const line=document.createElement('div');line.className='cric-range-preview';Object.assign(line.style,{left:a.x+'px',top:a.y+'px',width:length+'px',transform:'rotate('+angle+'rad)'});
 const tag=document.createElement('span');tag.textContent=d.toFixed(1)+' ft'+(Number.isFinite(limit)?' / '+limit+' ft':' — confirm range');line.append(tag);document.body.append(line);return ()=>line.remove();
}
export function attackGeometrySnapshot(source,target,scene){
 const token=t=>({uuid:t?.document?.uuid,x:t?.document?.x,y:t?.document?.y,elevation:t?.document?.elevation,level:t?.document?.level?.id??t?.document?.level??null,width:t?.document?.width,height:t?.document?.height});
 return {scene:scene?.id,grid:{size:scene?.grid?.size,distance:scene?.grid?.distance,units:scene?.grid?.units},source:token(source),target:token(target)};
}
export function attackGeometryIssue(actor,targetActor,receipt){
 if(receipt?.practice)return '';
 const {source,target,error}=selectedAttackTokens(actor,targetActor);
 if(error||!source||!target||!receipt?.geometry||JSON.stringify(attackGeometrySnapshot(source,target,canvas.scene))!==JSON.stringify(receipt.geometry))return 'Attack tokens, level, position or scale changed; confirm range again.';
 return '';
}
export async function preflightDirect(actor,item,targetActor=null,{practice=false}={}){
 const {source,target,error}=selectedAttackTokens(actor,targetActor);if(error){ui.notifications.warn(error);return null}
 if(!target){
  if(game.combat?.started)return ui.notifications.warn('Select one target; practice is not available in an encounter.')&&null;
  if(!practice&&!await CricDialogV2.confirm({window:{title:'Practice check'},content:'<p>No target selected. Practice only, outside encounters, no spend or damage?</p>',rejectClose:false}))return null;
  return {practice:true,targetActor:null};
 }
 const range=rangeFor(item),geometry=attackGeometrySnapshot(source,target,canvas.scene);
 const src=geom(source,target),dst=geom(target,source),scene=canvas.scene.id;
 let measured;
 try{measured=canvas.grid.measurePath([source.center,target.center]).distance}catch{return ui.notifications.warn('Scene distance could not be measured.')&&null}
 const ft=sceneFeet(measured,canvas.scene.grid.units);if(ft===null){ui.notifications.warn('Confirm scene units (feet or metres).');return null}
 // Collision API is advisory; missing or uncertain geometry requires WM confirmation.
 let lineOfEffect=false;try{lineOfEffect=source.checkCollision(target.center,{type:'sight',mode:'any'})===false}catch{}
 // For a confirmed natural reach, use actual measured distance. Same elevation/scene are validated below.
 dst.distanceFt=ft;dst.lineOfEffect=lineOfEffect;dst.contact=range.mode==='contact'&&Number.isFinite(range.maximum)&&ft<=range.maximum;
 let r=validateDirect({source:src,target:dst,range,activeScene:scene});
 const remove=preview(source,target,ft,range.maximum);try{
  if(r.status!=='eligible'){
   if(!game.user.isGM){ui.notifications.warn(r.reason+' Ask the WasteMaster to confirm.');return null}
   const v=await CricDialogV2.input({window:{title:'Range and position — '+item.name},content:'<p>Measured distance: '+ft.toFixed(1)+' ft. '+foundry.utils.escapeHTML(r.reason??'Confirm source-specific reach.')+'</p><label>Confirmed maximum (feet)<input name="maximum" type="number" min="0" value="'+(range.maximum??Math.ceil(ft))+'"></label><label>Reason for eligibility or source-specific exception<input name="reason"></label><label><input name="exception" type="checkbox"> Explicit exceptional geometry or out-of-range override</label><label><input name="save" type="checkbox"> Store confirmed maximum on this owned attack</label>',ok:{label:'Confirm attack'},rejectClose:false});
   if(!v||!v.reason?.trim())return null;
   const receipt={sourceUuid:src.uuid,targetUuid:dst.uuid,scene,reason:v.reason,maximum:Number(v.maximum),explicitException:v.exception===true};
   r=validateDirect({source:src,target:dst,range,activeScene:scene,wmConfirmation:receipt});
   if(r.status!=='eligible'){ui.notifications.warn(r.reason);return null}
   if(v.save&&!Number.isFinite(range.maximum)&&!v.exception&&Number(v.maximum)>0&&item.isOwner)await item.setFlag(M,'cometConfirmedRange',{confirmed:true,maximum:Number(v.maximum),by:game.user.id,source:item.uuid});
  }
  if(JSON.stringify(geometry)!==JSON.stringify(attackGeometrySnapshot(source,target,canvas.scene))){ui.notifications.warn('Attack geometry changed; reopen.');return null;}
  return {geometry,targetActor:target.actor,sourceTokenUuid:src.uuid,targetTokenUuid:dst.uuid,distanceFt:ft,maximum:r.maximum??range.maximum,override:r.override??false};
 }finally{if(remove)setTimeout(remove,1200)}
}
