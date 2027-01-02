// Canonical CR5 geometry. A board preview never implies line of effect, susceptibility,
// a successful check, movement, HP loss, or automatic inclusion of hidden actors.
import {sceneFeet} from './comet-range-contract.mjs';
import {sameActor} from './comet-token-instances.mjs';
import {readForm} from './comet-form-service.mjs';
import {activeWM} from './comet-integrity.mjs';
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const point=p=>p&&finite(p.x)&&finite(p.y)&&typeof p.id==='string'&&typeof p.level==='string'&&finite(p.elevation);
const sameLevel=(a,b)=>a.level===b.level&&a.elevation===b.elevation;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const EPS=1e-7;
export const areaShape=p=>['burst','cone','line'].includes(p?.shape);
export function geometryCandidates(profile,measure,source,anchor,targets){
 if(!point(source)||!Array.isArray(targets)||!targets.every(point))return {issue:'Invalid board token positions.'};
 const {shape}=profile,reach=measure.reach,extent=measure.extent,angle=measure.angle;
 if(!['point','self','touch','burst','cone','line','chain','wall'].includes(shape))return {issue:'Unsupported geometry.'};
 if(['touch','wall'].includes(shape))return {manual:true,ids:[]};
 if(!finite(reach)||reach<0||profile.reach===null||reach>profile.reach)return {issue:'Invalid measured reach.'};
 if(shape==='self')return {ids:[source.id]};
 if(shape==='point')return {ids:targets.filter(t=>sameLevel(source,t)&&t.id!==source.id&&distance(source,t)<=reach+EPS).map(t=>t.id)};
 if(shape==='chain'){
  if(!finite(extent)||extent<0||extent>profile.extent||!targets.length||new Set(targets.map(t=>t.id)).size!==targets.length||targets.some(t=>t.id===source.id||!sameLevel(source,t)))return {issue:'Invalid chain targets.'};
  if(distance(source,targets[0])>reach+EPS||targets.slice(1).some((t,i)=>distance(targets[i],t)>extent+EPS))return {issue:'Chain reach or jump distance exceeded.'};
  return {ids:targets.map(t=>t.id)};
 }
 if(shape==='burst'){
  if(!finite(extent)||extent<0||extent>profile.extent)return {issue:'Invalid burst radius.'};
  const center=reach===0?source:anchor;if(!point(center)||!sameLevel(source,center)||distance(source,center)>reach+EPS)return {issue:'Select a same-level burst center within reach.'};
  return {ids:targets.filter(t=>sameLevel(source,t)&&distance(center,t)<=extent+EPS).map(t=>t.id)};
 }
 if(!point(anchor)||!sameLevel(source,anchor)||distance(source,anchor)<=EPS)return {issue:'Select a same-level direction anchor distinct from the caster.'};
 const dx=anchor.x-source.x,dy=anchor.y-source.y,d=Math.hypot(dx,dy),ux=dx/d,uy=dy/d;
 if(shape==='cone'&&(!finite(angle)||angle<0||angle>profile.angle))return {issue:'Invalid cone angle.'};
 if(shape==='line'&&(!finite(extent)||extent<0||extent>profile.extent))return {issue:'Invalid line width.'};
 return {ids:targets.filter(t=>{
  if(t.id===source.id||!sameLevel(source,t))return false;
  const x=t.x-source.x,y=t.y-source.y,forward=x*ux+y*uy,side=Math.abs(x*uy-y*ux);
  if(shape==='line')return forward>=-EPS&&forward<=reach+EPS&&side<=extent/2+EPS;
  return Math.hypot(x,y)<=reach+EPS&&Math.atan2(side,forward)<=angle*Math.PI/360+EPS;
 }).map(t=>t.id)};
}
function tokenPoint(t,scale){
 const d=t?.document,c=t?.center,level=d?.level?.id??d?.level??'';
 if(!d?.uuid||typeof level!=='string'||!finite(c?.x)||!finite(c?.y))return null;
 return {id:d.uuid,x:c.x*scale,y:c.y*scale,level,elevation:Number(d.elevation??0)};
}
function context(actor){
 const board=globalThis.canvas,scene=board?.scene;
 if(!board?.ready||!scene?.id)return null;
 const scale=sceneFeet(Number(scene.grid?.distance),scene.grid?.units)/Number(scene.grid?.size);
 if(!finite(scale)||scale<=0)return null;
 const all=Array.from(board.tokens?.placeables??[]).filter(t=>t.actor);
 const matches=all.filter(t=>sameActor(t.actor,actor));
 const controlled=matches.filter(t=>t.controlled===true);
 const source=controlled.length===1?controlled[0]:matches.length===1?matches[0]:null;
 if(!source)return null;
 const tokens=all.map(t=>({token:t,point:tokenPoint(t,scale)})).filter(t=>point(t.point));
 const from=tokens.find(t=>t.token===source)?.point;
 if(!from)return null;
 return {scene:scene.id,scale,from,tokens};
}
const esc=x=>foundry.utils.escapeHTML(String(x??''));
const currentTargets=()=>Array.from(game.user.targets??[]);
const selectedIds=()=>currentTargets().map(t=>t.document?.uuid).sort();
function state(ctx,anchor,ids){
 return JSON.stringify({scene:ctx.scene,scale:ctx.scale,from:ctx.from,anchor,targets:ids.map(id=>ctx.tokens.find(t=>t.point.id===id)?.point??null)});
}
export function verifyAreaPlan(actor,plan,measure){
 const ctx=context(actor);
 if(!ctx)return 'Board or exact caster token changed.';
 if(['reach','extent','angle'].some(k=>(plan.measure[k]??null)!==(measure[k]??null)))return 'Area measurements changed; repeat the board preview.';
 const anchor=ctx.tokens.find(t=>t.point.id===plan.anchorId)?.point??null;
 if(JSON.stringify(selectedIds())!==JSON.stringify(plan.ids)||state(ctx,anchor,plan.ids)!==plan.fingerprint)return 'Caster, area anchor, target positions, level, scale or target selection changed; reopen.';
 return '';
}
export function selectedGeometryIssue(actor,profile,measure){
 const targetTokens=currentTargets();if(!targetTokens.length)return '';
 const ctx=context(actor);if(!ctx)return 'Select the exact caster on a scene with a confirmed feet/metre scale; otherwise use WM narrative alternate.';
 if(areaShape(profile))return 'Use the board area preview for a quantified area with targets, or choose WM narrative alternate.';
 const ts=targetTokens.map(t=>ctx.tokens.find(r=>r.token===t)?.point);
 if(ts.some(t=>!t))return 'Selected target token is not on the verified board.';
 if(['touch','wall'].includes(profile.shape))return ts.every(t=>sameLevel(ctx.from,t))?'':'Touch and wall effects require same-level targets or explicit WM alternate; anatomy and placement remain adjudicated.';
 if(profile.shape==='point'&&ts.length!==1)return 'A point effect requires one exact target.';
 const result=geometryCandidates(profile,measure,ctx.from,null,ts);
 return result.issue||(!ts.every(t=>result.ids.includes(t.id))?'Target outside the source geometry or level.':'');
}
export async function prepareAffinityArea(actor,profile){
 if(!areaShape(profile)||!activeWM())return null;
 const ctx=context(actor);if(!ctx)return null;
 const selection=currentTargets();
 const anchor=profile.shape==='burst'&&profile.reach===0?null:selection.length===1?ctx.tokens.find(t=>t.token===selection[0])?.point:null;
 if(profile.shape!=='burst'||profile.reach!==0){if(!anchor)return null;}
 const geometryKeys=['reach','extent','angle'].filter(k=>profile[k]!==null);
 const v=await readForm('Preview '+profile.application,'<form><p>Use an exact caster and '+(anchor?'the targeted token as area center or direction':'the caster as center')+'. This preview uses token centers on the same level and elevation. WM confirms terrain, cover, allies, anatomy and physical eligibility.</p>'+geometryKeys.map(k=>'<label>'+esc(k)+' (max '+esc(profile[k])+')<input type="number" name="'+k+'" min="0" max="'+profile[k]+'" step="any" value="'+profile[k]+'"></label>').join('')+'</form>',geometryKeys,'Preview area');
 if(!v)return null;
 const measure=Object.fromEntries(geometryKeys.map(k=>[k,v[k].trim()?Number(v[k]):NaN]));
 const eligible=ctx.tokens.filter(t=>!t.token.document.hidden);
 const result=geometryCandidates(profile,measure,ctx.from,anchor,eligible.map(t=>t.point));if(result.issue){ui.notifications.warn(result.issue);return null;}
 const rows=eligible.filter(t=>result.ids.includes(t.point.id));if(rows.length>40){ui.notifications.warn('Too many candidates for a single guided action; resolve with the WM.');return null;}
 const keys=rows.map((_,i)=>'target'+i);
 const choice=await readForm('Confirm eligible area targets','<form><p>Select only eligible targets after cover and terrain review. No effects or damage are applied by this selection.</p>'+rows.map((r,i)=>'<label><input type="checkbox" name="'+keys[i]+'" '+(r.point.id===ctx.from.id?'':'checked')+'> '+esc(r.token.name)+'</label>').join('')+'<label><input type="checkbox" name="confirm"> Replace my current target selection with these tokens</label></form>',['confirm',...keys],'Select targets');
 if(!choice?.confirm||!activeWM())return null;
 const chosen=rows.filter((_,i)=>choice[keys[i]]),ids=chosen.map(r=>r.point.id).sort(),fresh=context(actor);
 if(!fresh||state(ctx,anchor,ids)!==state(fresh,fresh.tokens.find(t=>t.point.id===anchor?.id)?.point??null,ids)){ui.notifications.warn('Board changed; preview again.');return null;}
 if(typeof game.user.targets?.clear!=='function'||typeof game.user.targets?.add!=='function'){ui.notifications.warn('Native target selection unavailable. Use manual adjudication.');return null;}
 game.user.targets.clear();for(const r of chosen)game.user.targets.add(r.token);
 if(JSON.stringify(selectedIds())!==JSON.stringify(ids)){ui.notifications.warn('Target selection could not be verified.');return null;}
 return {ids,measure,anchorId:anchor?.id??null,fingerprint:state(fresh,anchor,ids)};
}
