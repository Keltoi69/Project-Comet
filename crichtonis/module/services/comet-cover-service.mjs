import {activeWM} from './comet-integrity.mjs';
import {coverIntersection,polygonFor,validateGeometry,drawingPolygon,parseVertices} from './comet-geometry.mjs';
import {readForm} from './comet-form-service.mjs';
import { showCricDialog } from '../utils/dialog-v14.mjs';
// D14–18/D23: shared scene-owned barriers; explicit rectangular placement and direction.
export const COVER_PRESETS = Object.freeze({ 'Thin wooden furniture':[5,1],'Wooden door':[8,2],'Heavy wooden barricade':[15,3],'Scrap metal barricade':[20,4],'Vehicle door':[20,5],'Sandbag emplacement':[30,6],'Reinforced steel door':[40,8],'Concrete barricade':[50,10],'Ancient armored bulkhead':[80,15] });
export function intersectRect(a,b,r) {
 if(!a||!b||![a.x,a.y,b.x,b.y,r.x,r.y,r.width,r.height].every(Number.isFinite)||r.width<=0||r.height<=0)return null;
 // Clip segment to rectangle. No cover when the attack begins or ends inside the barrier: WM must adjudicate.
 const inside=p=>p.x>=r.x&&p.x<=r.x+r.width&&p.y>=r.y&&p.y<=r.y+r.height;
 if(inside(a)||inside(b))return null;
 let lo=0,hi=1;
 for(const [start,delta,min,max] of [[a.x,b.x-a.x,r.x,r.x+r.width],[a.y,b.y-a.y,r.y,r.y+r.height]]) {
  if(!delta){if(start<min||start>max)return null;continue}
  const x=(min-start)/delta,y=(max-start)/delta;lo=Math.max(lo,Math.min(x,y));hi=Math.min(hi,Math.max(x,y));if(lo>hi)return null;
 }
 return lo>0&&lo<1?lo:null;
}
export function applicableCover(barriers,a,b,{overrideIds=null,limb='torso',level=null}={}) {
 return barriers.filter(layer=>layer.hp>0 && (overrideIds?overrideIds.includes(layer.id): coverIntersection(a,b,layer,{level}).t!==null && !(layer.exposedLocations??[]).includes(limb)));
}
export function coverResolution(incoming,barriers,a,b,{overrideIds=null,limb='torso',level=null}={}) {
 let remaining=Math.max(0,Number(incoming)||0);
 const ordered=applicableCover(barriers,a,b,{overrideIds,limb,level}).map(layer=>({layer,t:coverIntersection(a,b,layer,{level}).t})).filter(({layer,t})=>layer.hp>0&&layer.block>0&&(overrideIds?overrideIds.includes(layer.id):t!==null)).sort((x,y)=>overrideIds?overrideIds.indexOf(x.layer.id)-overrideIds.indexOf(y.layer.id):x.t-y.t);
 const changes=[];
 for(const {layer} of ordered){const absorbed=Math.min(remaining,layer.hp,layer.block);if(!absorbed)continue;remaining-=absorbed;changes.push({...layer,hp:layer.hp-absorbed,absorbed})}
 return {remaining,changes};
}
const sceneQueues=new Map();
function serialScene(scene,fn){const prior=sceneQueues.get(scene.id)??Promise.resolve();const next=prior.catch(()=>{}).then(fn);sceneQueues.set(scene.id,next);return next.finally(()=>{if(sceneQueues.get(scene.id)===next)sceneQueues.delete(scene.id)});}
export class CometCoverService {
 static list(scene){return Object.values(scene?.getFlag?.('crichtonis','sharedCover')??{});}
 static async create(scene,layer) {
  if(!activeWM())throw Error('Only WM may designate shared cover.');
  if(!scene||![layer.hp,layer.block,layer.x,layer.y,layer.width,layer.height].every(Number.isFinite)||layer.hp<0||layer.block<0||layer.width<=0||layer.height<=0)throw Error('Invalid cover geometry or profile.');
  if(!Number.isFinite(layer.maxHP??layer.hp)||(layer.maxHP??layer.hp)<layer.hp)throw Error('Cover HP exceeds maximum.');
  validateGeometry(layer);
  return serialScene(scene,async()=>{const id=foundry.utils.randomID();const record={...layer,id,maxHP:layer.maxHP??layer.hp,mode:layer.mode||'partial',level:layer.level||null,exposedLocations:layer.exposedLocations??[]};
  await scene.update({['flags.crichtonis.sharedCover.'+id]:record});return record;});
 }
 static async resolve(scene,incoming,a,b,opts={}) {
  if(!activeWM())throw Error('Shared cover damage must be resolved by WM.');
  if(!scene)throw Error('Select an active scene.');
  return serialScene(scene,async()=>{
   const layers=this.list(scene);const result=coverResolution(incoming,layers,a,b,opts);
   if(result.changes.length){const patch={};for(const {id,hp} of result.changes)patch['flags.crichtonis.sharedCover.'+id+'.hp']=hp;await scene.update(patch)}
   return result;
  });
 }
 static async update(scene,id,changes){
  if(!activeWM())throw Error('Only WM may edit shared cover.');
  return serialScene(scene,async()=>{const layers=Object.fromEntries(this.list(scene).map(x=>[x.id,x]));const old=layers[id];if(!old)throw Error('Cover not found.');
  if(changes===null){await scene.update({['flags.crichtonis.sharedCover.'+id]:new foundry.data.operators.ForcedDeletion()});return null;}
  else {const n={...old,...changes,id};if(![n.hp,n.maxHP,n.block,n.x,n.y,n.width,n.height].every(Number.isFinite)||n.hp<0||n.hp>n.maxHP||n.block<0||n.width<=0||n.height<=0)throw Error('Invalid cover profile.');validateGeometry(n);layers[id]=n;}
  await scene.update({['flags.crichtonis.sharedCover.'+id]:layers[id]});return layers[id];});
 }
 static async directDamage(scene,id,damage,armor=0){
  if(!activeWM()||!Number.isFinite(damage)||damage<0||!Number.isFinite(armor)||armor<0)throw Error('WM confirms actual eligible direct damage and explicit armor.');
  return serialScene(scene,async()=>{const layers=Object.fromEntries(this.list(scene).map(x=>[x.id,x])),layer=layers[id];if(!layer)throw Error('Missing cover.');
  layers[id]={...layer,hp:Math.max(0,layer.hp-Math.max(0,damage-armor))};await scene.update({['flags.crichtonis.sharedCover.'+id+'.hp']:layers[id].hp});return layers[id]});
 }
 static positions(actor,target,receipt=null){
  const exact=uuid=>(globalThis.canvas?.tokens?.placeables??[]).filter(t=>t.document?.uuid===uuid);
  const a=receipt?.sourceTokenUuid?exact(receipt.sourceTokenUuid):actor?.getActiveTokens?.()??[],b=receipt?.targetTokenUuid?exact(receipt.targetTokenUuid):target?.getActiveTokens?.()??[];
  if(a.length!==1||b.length!==1||!globalThis.canvas?.scene)return null;
  const level=t=>t.document?.level?.id??t.document?.level??null;
  const point=t=>({...t.center,z:Number(t.document?.elevation??0),level:level(t)});
  return {scene:canvas.scene,a:point(a[0]),b:point(b[0]),level:level(a[0])===level(b[0])?level(a[0]):null};
 }
 static targeting(actor,target,limb,receipt=null){
  const p=this.positions(actor,target,receipt);if(!p){const scene=globalThis.canvas?.scene,ambiguous=this.list(scene).filter(l=>l.hp>0);return {scene,requiresWM:ambiguous.length>0,ambiguous,layers:[],full:false};}
  const layers=applicableCover(this.list(p.scene),p.a,p.b,{limb,level:p.level});
  const ambiguous=this.list(p.scene).filter(l=>l.hp>0&&coverIntersection(p.a,p.b,l,{level:p.level}).ambiguous);
  return {...p,layers,ambiguous,requiresWM:ambiguous.length>0,full:layers.some(l=>l.mode==='full')};
 }
 static async chooseOverride(scene,automatic,ambiguous){
  const e=x=>foundry.utils.escapeHTML(String(x??''));
  const candidates=[...automatic,...ambiguous].filter((l,i,a)=>a.findIndex(x=>x.id===l.id)===i);
  const v=await new Promise(resolve=>showCricDialog({title:'WasteMaster cover override',content:'<form><p>Confirm layers in attacker-to-target order; ambiguous endpoints, elevation and level require WM adjudication. Enter comma-separated IDs in exact order. Blank explicitly means no cover.</p><ul>'+candidates.map(l=>'<li>'+e(l.name)+' — '+e(l.id)+' · '+l.hp+' HP / Block '+l.block+'</li>').join('')+'</ul><label>Ordered eligible IDs<input name="ids" value="'+e(automatic.map(l=>l.id).join(','))+'"></label></form>',buttons:{ok:{label:'Confirm layers',callback:h=>resolve(h[0].querySelector('form').elements.ids.value)},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
  if(v===null)return null;const ids=v.split(',').map(x=>x.trim()).filter(Boolean);
  if(new Set(ids).size!==ids.length||ids.some(id=>!this.list(scene).some(l=>l.id===id&&l.hp>0)))throw Error('Select unique existing cover IDs.');
  return ids;
 }
 static async openDialog(existing=null,{temporarySource=null,authorize=null}={}) {
  if(!game.user?.isGM)return;
  const scene=globalThis.canvas?.scene;if(!scene)return ui.notifications.warn('Select a scene.');
  const drawing=canvas.drawings?.controlled?.[0]?.document;
  const e=x=>foundry.utils.escapeHTML(String(x??''));
  const opts=Object.entries(COVER_PRESETS).map(([name,[hp,block]])=>'<option value="'+e(name)+'">'+e(name)+': '+hp+' HP / Block '+block+'</option>').join('');
  const num=(k,v,min='')=>'<label>'+e(k)+'<input name="'+k+'" type="number" step="any" '+(min!==''?'min="'+min+'"':'')+' value="'+e(v)+'"></label>';
  const fields=['melt','preset','name','hp','maxHP','block','mode','exposed','x','y','width','height','rotation','vertices','native','bottom','top','facing','arc','level'];
  const raw=await readForm(existing?'Edit shared cover':'Designate shared cover','<form><p>Use rectangle/rotation or absolute polygon vertices. Selected drawing geometry is copied in scene pixels; re-designate after changing the drawing. Height bounds use scene elevation units. Leave blank for same-elevation legacy cover. One-sided facing is incoming bearing (0 = north, 90 = east); leave blank for every direction. Ambiguous endpoint/level/height geometry requires WM review.</p><label>Preset<select name="preset">'+opts+'</select></label><label>Name<input name="name" value="'+e(existing?.name??'')+'"></label>'+num('hp',existing?.hp??'',0)+num('maxHP',existing?.maxHP??'',0)+num('block',existing?.block??'',0)+'<label>Protection<select name="mode"><option value="partial">Partial</option><option value="full" '+(existing?.mode==='full'?'selected':'')+'>Full</option></select></label><label>Exposed hit locations, comma separated<input name="exposed" value="'+e((existing?.exposedLocations??[]).join(','))+'"></label>'+num('x',existing?.x??drawing?.x??0)+num('y',existing?.y??drawing?.y??0)+num('width',existing?.width??drawing?.shape?.width??100,1)+num('height',existing?.height??drawing?.shape?.height??100,1)+num('rotation',existing?.rotation??0)+'<label>Polygon vertices (x,y; x,y; …; blank = rectangle)<textarea name="vertices">'+e((existing?.vertices??[]).map(p=>p.x+','+p.y).join('; '))+'</textarea></label><label><input type="checkbox" name="native" '+(!existing&&drawing?'checked':'')+'> Copy selected native drawing: '+e(drawing?.name??drawing?.id??'none')+'</label>'+num('bottom',existing?.bottom??'')+num('top',existing?.top??'')+num('facing',existing?.facing??'')+num('arc',existing?.arc??180)+'<label>Level ID (blank = any same-level path)<input name="level" value="'+e(existing?.level??'')+'"></label>'+(temporarySource?'<label>Confirmed melt time / condition<input name="melt" required></label><p>Temporary cover: explicitly enter HP, maximum, Block and geometry; no preset values are inferred.</p>':'')+'</form>',fields);
  if(!raw)return;
  try{
   if(temporarySource&&(raw.hp===''||raw.block===''||raw.maxHP===''||!raw.melt.trim()))throw Error('Confirm HP, maximum, Block and melt duration explicitly.');
   const [hp,block]=COVER_PRESETS[raw.preset],optional=k=>raw[k]===''?null:Number(raw[k]);
   const vertices=raw.native?drawingPolygon(drawing):raw.vertices.trim()?parseVertices(raw.vertices):null;
   if(raw.native&&!vertices)throw Error('Select a native rectangle/polygon drawing first.');
   let bounds=Object.fromEntries(['x','y','width','height','rotation'].map(k=>[k,Number(raw[k])]));
   if(vertices){const xs=vertices.map(p=>p.x),ys=vertices.map(p=>p.y);bounds={x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys),rotation:0};}
   const layer={name:raw.name.trim()||raw.preset,hp:optional('hp')??hp,maxHP:optional('maxHP')??optional('hp')??hp,block:optional('block')??block,mode:raw.mode,exposedLocations:raw.exposed.split(',').map(x=>x.trim()).filter(Boolean),...bounds,vertices,bottom:optional('bottom'),top:optional('top'),facing:optional('facing'),arc:optional('arc')??180,level:raw.level.trim()||null,sourceDrawingId:raw.native?drawing.id:null};
   if(layer.hp>layer.maxHP||![layer.hp,layer.maxHP,layer.block].every(n=>Number.isFinite(n)&&n>=0))throw Error('Invalid HP/Block.');
   validateGeometry(layer);
   if(temporarySource)Object.assign(layer,{temporarySource,melt:raw.melt.trim(),name:raw.name.trim()||'Temporary ice cover'});
   if(authorize&&!await authorize())return;
   const saved=existing?await this.update(scene,existing.id,layer):await this.create(scene,layer);
   ui.notifications.info('Shared cover saved.');return saved;
  }catch(err){ui.notifications.warn(err.message)}
 }
 static async manageDialog(){
  if(!game.user?.isGM||!globalThis.canvas?.scene)return;const scene=canvas.scene,layers=this.list(scene);
  const e=foundry.utils.escapeHTML;
  const raw=await new Promise(resolve=>showCricDialog({title:'Shared cover designer',content:'<form><table><thead><tr><th>Cover</th><th>HP</th><th>Block</th><th>Location</th></tr></thead><tbody>'+layers.map(l=>'<tr><td>'+e(l.name)+' ('+e(l.mode??'partial')+')'+(l.melt?' — melt: '+e(l.melt):'')+'</td><td>'+l.hp+'/'+l.maxHP+'</td><td>'+l.block+'</td><td>'+[l.x,l.y,l.width,l.height].join(', ')+'</td></tr>').join('')+'</tbody></table><label>Cover<select name="layer">'+layers.map(l=>'<option value="'+e(l.id)+'">'+e(l.name)+'</option>').join('')+'</select></label><label>Actual eligible direct-attack HP<input name="damage" type="number" min="0" value="0"></label><label>Explicit armor reduction<input name="armor" type="number" min="0" value="0"></label></form>',buttons:Object.fromEntries(['add','edit','damage','remove','cancel'].map(k=>[k,{label:({add:'Create',edit:'Edit / repair',damage:'Direct attack',remove:'Remove',cancel:'Close'})[k],callback:h=>{const f=h[0].querySelector('form');resolve(k==='cancel'?null:{mode:k,id:f.elements.layer?.value,damage:Number(f.elements.damage.value),armor:Number(f.elements.armor.value)})}}])),close:()=>resolve(null)}));
  if(!raw)return;if(raw.mode==='add')return this.openDialog();
  const target=layers.find(x=>x.id===raw.id);if(!target)return ui.notifications.warn('Select cover first.');
  if(raw.mode==='edit')return this.openDialog(target);
  if(raw.mode==='damage')return this.directDamage(scene,target.id,raw.damage,raw.armor);
  if(raw.mode==='remove'&&await foundry.applications.api.DialogV2.confirm({window:{title:'Remove cover?'},content:'<p>Remove the persistent cover record?</p>',rejectClose:false}))return this.update(scene,target.id,null);
 }
}
