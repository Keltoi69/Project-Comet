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
export function coverResolution(incoming,barriers,a,b,{overrideIds=null}={}) {
 let remaining=Math.max(0,Number(incoming)||0);
 const ordered=barriers.map(layer=>({layer,t:intersectRect(a,b,layer)})).filter(({layer,t})=>layer.hp>0&&layer.block>0&&(overrideIds?overrideIds.includes(layer.id):t!==null)).sort((x,y)=>overrideIds?overrideIds.indexOf(x.layer.id)-overrideIds.indexOf(y.layer.id):x.t-y.t);
 const changes=[];
 for(const {layer} of ordered){const absorbed=Math.min(remaining,layer.hp,layer.block);if(!absorbed)continue;remaining-=absorbed;changes.push({...layer,hp:layer.hp-absorbed,absorbed})}
 return {remaining,changes};
}
const sceneQueues=new Map();
export class CometCoverService {
 static list(scene){return Object.values(scene?.getFlag?.('crichtonis','sharedCover')??{});}
 static async create(scene,layer) {
  if(!game.user?.isGM)throw Error('Only WM may designate shared cover.');
  if(!scene||![layer.hp,layer.block,layer.x,layer.y,layer.width,layer.height].every(Number.isFinite)||layer.hp<0||layer.block<0||layer.width<=0||layer.height<=0)throw Error('Invalid cover geometry or profile.');
  const id=foundry.utils.randomID();const record={...layer,id,maxHP:layer.hp};
  await scene.setFlag('crichtonis','sharedCover',{...Object.fromEntries(this.list(scene).map(x=>[x.id,x])),[id]:record});return record;
 }
 static async resolve(scene,incoming,a,b,opts={}) {
  if(!game.user?.isGM)throw Error('Shared cover damage must be resolved by WM.');
  if(!scene)throw Error('Select an active scene.');
  const prior=sceneQueues.get(scene.id)??Promise.resolve();
  const next=prior.catch(()=>{}).then(async()=>{
   const layers=this.list(scene);const result=coverResolution(incoming,layers,a,b,opts);
   if(result.changes.length){const updated=Object.fromEntries(layers.map(x=>[x.id,x]));for(const {absorbed,...x} of result.changes)updated[x.id]=x;await scene.setFlag('crichtonis','sharedCover',updated)}
   return result;
  });sceneQueues.set(scene.id,next);try{return await next}finally{if(sceneQueues.get(scene.id)===next)sceneQueues.delete(scene.id)}
 }
 static async openDialog() {
  if(!game.user?.isGM)return;
  const scene=canvas.scene;if(!scene)return ui.notifications.warn('Select a scene.');
  const drawing=canvas.drawings?.controlled?.[0]?.document;
  const opts=Object.entries(COVER_PRESETS).map(([name,[hp,block]])=>`<option value="${name}">${name}: ${hp} HP / Block ${block}</option>`).join('');
  const raw=await new Promise(resolve=>showCricDialog({title:'Designate shared cover',content:`<form><p>Use selected drawing bounds or enter scene pixel rectangle. Edit HP and Block if needed. Rectangular geometry only; WM adjudicates elevation, partial cover and unusual attacks.</p><label>Preset<select name="preset">${opts}</select></label><label>HP override<input name="hp" type="number" min="0" placeholder="Preset"></label><label>Block override<input name="block" type="number" min="0" placeholder="Preset"></label>${['x','y','width','height'].map((k,i)=>`<label>${k}<input name="${k}" type="number" value="${[drawing?.x??0,drawing?.y??0,drawing?.shape?.width??100,drawing?.shape?.height??100][i]}"></label>`).join('')}</form>`,buttons:{ok:{label:'Create',callback:h=>{const f=(h[0]??h).querySelector('form');const [hp,block]=COVER_PRESETS[f.preset.value];resolve({name:f.preset.value,hp:f.hp.value===''?hp:Number(f.hp.value),block:f.block.value===''?block:Number(f.block.value),...Object.fromEntries(['x','y','width','height'].map(k=>[k,Number(f[k].value)]))})}},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
  if(raw)try{await this.create(scene,raw);ui.notifications.info('Shared cover designated for this scene.')}catch(e){ui.notifications.warn(e.message)}
 }
}
