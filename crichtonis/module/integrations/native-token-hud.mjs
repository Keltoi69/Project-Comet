import {CrichtonisConditionEngine} from '../services/condition-engine.mjs';
import {CricDialogV2} from '../utils/dialog-v14.mjs';
import {activeWM} from '../services/comet-integrity.mjs';
import {openTokenLight} from '../services/comet-light-service.mjs';
// Crichtonis controls use Foundry's native Token HUD render hook.
// No external UI library is required.
export function hudActionAllowed(actor,user=globalThis.game?.user){
 return !!actor&&!!user&&(user.isGM===true||actor.isOwner===true);
}
export function registerCrichtonisTokenHUD(){
 Hooks.on('renderTokenHUD',(app,html)=>{
  const root=html?.querySelector?html:null;
  const tokenDoc=app.object?.document??app.token?.document;
  const actor=tokenDoc?.actor??app.object?.actor;
  if(!root||!hudActionAllowed(actor))return;
  const controls=[
   ['light','Toggle inventory light','fa-lightbulb','right',()=>openTokenLight(tokenDoc)],
   ['sheet','Open Crichtonis Sheet','fa-id-card','left',()=>actor.sheet?.render({force:true})],
   ['ration','Consume Ration','fa-drumstick-bite','right',()=>actor.consumeRation()],
   ['water','Consume Water','fa-tint','right',()=>actor.consumeWater()]
  ];
  if(activeWM())controls.push(['conditions','WasteMaster condition sources','fa-notes-medical','left',async()=>{
    const effects=Array.from(actor.effects??[]).filter(e=>e.flags?.crichtonis?.coreStatus&&!e.flags.crichtonis.wound);
    const esc=foundry.utils.escapeHTML;
    const limbs=Object.keys(actor.system?.limbs??{}).filter(k=>k!=='handsFeet');
    const v=await CricDialogV2.input({window:{title:'Condition sources — '+actor.name},content:'<label>Action<select name="op"><option value="remove">Treat/remove one instance</option><option value="dark">Mark darkness</option><option value="burn">Mark burning</option></select></label><label>Instance<select name="instance">'+effects.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.name+' — '+(e.flags.crichtonis.source??'')+' '+(e.flags.crichtonis.targetLimb??''))+'</option>').join('')+'</select></label><label>Exposure<select name="limb"><option value="all">Whole body/all applicable limbs</option>'+limbs.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join('')+'</select></label>',ok:{label:'Apply'},rejectClose:false});
    if(!v)return;if(v.op==='remove'&&v.instance)return CrichtonisConditionEngine.removeInstance(actor,v.instance);
    if(v.op==='dark')return CrichtonisConditionEngine.apply(actor,'crichtonis.in-darkness',{source:'WM token environment'});
    if(v.op==='burn')for(const limb of v.limb==='all'?limbs:[v.limb])await CrichtonisConditionEngine.apply(actor,'crichtonis.on-fire',{source:'WM token exposure',targetLimb:limb});
  }]);
  for(const [key,title,icon,col,perform] of controls){
   if((key==='ration'&&typeof actor.consumeRation!=='function')||(key==='water'&&typeof actor.consumeWater!=='function')||root.querySelector('[data-comet-native-hud="'+key+'"]'))continue;
   const b=document.createElement('button');b.type='button';b.className='control-icon comet-native-hud';b.dataset.cometNativeHud=key;b.title=title;b.setAttribute('aria-label',title);
   const i=document.createElement('i');i.className='fas '+icon+' fa-fw';i.setAttribute('aria-hidden','true');b.append(i);
   b.addEventListener('click',async event=>{
    event.preventDefault();event.stopPropagation();
    if(!hudActionAllowed(actor)||b.disabled)return;
    b.disabled=true;
    try{await perform();}catch(error){console.error('Crichtonis | Token HUD action',error);ui.notifications.error('Unable to complete '+title.toLowerCase()+'.');}
    finally{b.disabled=false;}
   });
   (root.querySelector('.col.'+col)??root.querySelector('.'+col)??root).append(b);
  }
 });
}
