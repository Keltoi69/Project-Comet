import {batch,ok,eq,throws,uid} from './quench-fixtures.mjs';
import {COMET_THEMES,mayAnimate} from '../ui/comet-theme-presets.mjs';
import {animateCoins,receiptFor} from '../ui/comet-coin-renderer.mjs';
import {manualCoinFlip,validateManualFlips} from '../ui/comet-chat-tools.mjs';

const scope='crichtonis', root=()=>document.documentElement;
const token=k=>root().style.getPropertyValue(k).trim();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const set=(k,v)=>game.settings.set(scope,k,v);
async function withClientSettings(values,fn){
 const original=Object.fromEntries(Object.keys(values).map(k=>{
  eq(game.settings.settings.get(scope+'.'+k)?.scope,'client',k+' must be local');
  return [k,game.settings.get(scope,k)];
 }));
 try{for(const [k,v] of Object.entries(values))await set(k,v);return await fn();}
 finally{
  const errors=[];
  for(const [k,v] of Object.entries(original).reverse())try{await set(k,v);}catch(e){errors.push(k+': '+e.message);}
  if(errors.length)throw Error('Client settings restoration failed: '+errors.join('; '));
 }
}
function stages(label){return Array.from(document.querySelectorAll('.cric-coin-stage')).filter(e=>e.getAttribute('aria-label')?.startsWith(label+': '));}
async function waitFor(check,description,timeout=6000){
 const end=Date.now()+timeout;
 do{const result=check();if(result)return result;await sleep(25);}while(Date.now()<end);
 throw Error(description);
}
async function withReceipt(flips,fn){
 const group={label:'Quench coin '+uid(),flips,autoSuccesses:2};
 try{return await fn(group);}finally{for(const el of stages(group.label))el.remove();}
}
function assertStage(stage,group){
 eq(stage.getAttribute('role'),'status');
 ok(stage.parentElement===document.body,'Board overlay is not attached to the game viewport');
 eq(stage.getAttribute('aria-label'),group.label+': '+group.flips.map(f=>f?'Heads':'Tails').join(', '));
 const bodies=Array.from(stage.querySelectorAll('.cric-coin-body'));
 eq(bodies.length,Math.min(16,group.flips.length));
 for(const [i,body] of bodies.entries()){
  eq(body.style.getPropertyValue('--turn'),group.flips[i]?'1080deg':'1260deg','settled face '+i);
  for(const selector of ['.cric-coin-heads','.cric-coin-tails']){
   const face=body.querySelector(selector);ok(face,'Missing coin face');
   eq(face.width,256);eq(face.height,256);
   ok(face.getContext('2d').getImageData(128,128,1,1).data[3]>0,'Coin face is blank');
  }
 }
 const css=getComputedStyle(stage);eq(css.position,'fixed');eq(css.pointerEvents,'none');
 ok(stage.querySelector('.cric-coin-caption').textContent.includes(group.flips.filter(Boolean).length+' heads'));
 ok(stage.querySelector('.cric-coin-caption').textContent.includes(group.flips.filter(x=>!x).length+' tails'));
}
batch('appearance','Client theme and board coin visuals',[
 ['Settled receipts preserve exact heads/tails and separate automatic successes',()=>{
  const roll={flips:[1,0,1],successes:4};const r=receiptFor(roll,'Fixture');
  eq(r.flips.join(','),'1,0,1');eq(r.autoSuccesses,2);eq(roll.flips.join(','),'1,0,1');
  eq(receiptFor({flips:[],successes:2}),null);
 },'pure'],
 ['Visibility gate rejects hidden, blind and nonrecipient coin receipts',()=>{
  const player={id:'player',isGM:false},msg={visible:true,isContentVisible:true,whisper:[],author:{id:'other'}};
  eq(mayAnimate(msg,player),true);eq(mayAnimate({...msg,visible:false},player),false);
  eq(mayAnimate({...msg,isContentVisible:false},player),false);eq(mayAnimate({...msg,blind:true},player),false);
  eq(mayAnimate({...msg,whisper:['other']},player),false);eq(mayAnimate({...msg,whisper:['player']},player),true);
 },'pure'],
 ['Manual flip count and target bounds are enforced without changing rolls',()=>{
  eq(validateManualFlips('3','').n,3);eq(validateManualFlips(100,0).t,0);
  for(const n of [0,101,1.5,NaN])throws(()=>validateManualFlips(n,''));
  for(const t of [-1,101,1.5])throws(()=>validateManualFlips(1,t));
 },'pure'],
 ['Apply every society preset, then switch back to a legacy palette',async()=>{
  await withClientSettings({customThemeOverrides:false,preset:'wasteland'},async()=>{
   const legacy=token('--cric-surface-0');
   for(const [key,theme] of Object.entries(COMET_THEMES)){
    await set('preset',key);eq(root().dataset.crichtonisThemePreset,key);
    eq(token('--crichtonis-sheet-accent'),theme.accent);eq(token('--cric-surface-0'),theme.bg);
   }
   await set('preset','wasteland');eq(token('--cric-surface-0'),legacy,'Legacy surface must be restored');
  });
 }],
 ['Enable and disable theme textures, custom colors, density and tab sizing',async()=>{
  await withClientSettings({preset:'lost',themeTextures:false,customThemeOverrides:false,accent:'#123456',density:'compact',tabWidth:200},async()=>{
   const probe=document.createElement('div');probe.className='crichtonis';const content=document.createElement('div');content.className='window-content';probe.append(content);document.body.append(probe);
   try{
    eq(root().dataset.crichtonisThemeTexture,'false');const plain=getComputedStyle(content).backgroundImage;
    await set('themeTextures',true);eq(root().dataset.crichtonisThemeTexture,'true');
    const textured=getComputedStyle(content).backgroundImage;ok(textured!==plain&&textured.includes('gradient'),'Texture CSS not applied');
    await set('themeTextures',false);eq(getComputedStyle(content).backgroundImage,plain);
    eq(token('--crichtonis-sheet-accent'),COMET_THEMES.lost.accent);await set('customThemeOverrides',true);
    eq(token('--crichtonis-sheet-accent'),'#123456');await set('customThemeOverrides',false);eq(token('--crichtonis-sheet-accent'),COMET_THEMES.lost.accent);
    eq(token('--crichtonis-density-scale'),'0.88');await set('density','roomy');eq(token('--crichtonis-density-scale'),'1.12');eq(token('--cric-tab-width'),'200px');
   }finally{probe.remove();}
  });
 }],
 ['Board toss paints settled heads and tails, is noninteractive and clears itself',async()=>{
  await withClientSettings({coinVisualMode:'full',coinReducedMotion:true,coinStyle:'match',preset:'prime'},()=>withReceipt([1,0,1],async group=>{
   animateCoins(group);const stage=stages(group.label)[0];ok(stage,'Board overlay missing');
   assertStage(stage,group);ok(!stage.classList.contains('compact'));ok(stage.classList.contains('still'));
   eq(getComputedStyle(stage.querySelector('.cric-coin-body')).animationName,'none');
   await waitFor(()=>!stage.isConnected,'Board overlay did not clear');
  }));
 }],
 ['Normal motion uses toss and spin CSS unless the operating system requests reduced motion',async()=>{
  await withClientSettings({coinVisualMode:'full',coinReducedMotion:false},()=>withReceipt([0,1],async group=>{
   animateCoins(group);const stage=stages(group.label)[0];ok(stage);assertStage(stage,group);
   const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   eq(getComputedStyle(stage.querySelector('.cric-coin-throw')).animationName,reduced?'none':'cric-toss');
   eq(getComputedStyle(stage.querySelector('.cric-coin-body')).animationName,reduced?'none':'cric-spin');
   await waitFor(()=>!stage.isConnected,'Animated overlay did not clear');
  }));
 }],
 ['Compact custom coin mode and large pool cap preserve total receipt',async()=>{
  await withClientSettings({coinVisualMode:'compact',coinReducedMotion:true,coinStyle:'custom',coinCustomMetal:'#123456',coinCustomLight:'#abcdef',coinCustomDark:'#345678'},()=>withReceipt(Array.from({length:19},(_,i)=>i%2),async group=>{
   animateCoins(group);const stage=stages(group.label)[0];ok(stage);ok(stage.classList.contains('compact'));assertStage(stage,group);
   ok(stage.querySelector('.cric-coin-caption').textContent.includes('3 more in chat'));ok(stage.querySelector('.cric-coin-caption').textContent.includes('2 automatic successes'));
  }));
 }],
 ['Disabled visuals and malformed or empty receipts create no board elements',async()=>{
  await withClientSettings({coinVisualMode:'off'},()=>withReceipt([1,0],async group=>{
   animateCoins(group);eq(stages(group.label).length,0);await set('coinVisualMode','full');
   animateCoins({...group,flips:[]});animateCoins({...group,flips:[2]});eq(stages(group.label).length,0);
  }));
 }],
 ['Native manual self-only chat flip triggers a board overlay with the actual settled receipt',async f=>{
  await withClientSettings({coinVisualMode:'full',coinReducedMotion:true},async()=>{
   const prior=new Set(stages('Manual coin flip'));let stage;
   try{
    const msg=f.track(await manualCoinFlip(3,2,'self'));const r=msg.flags.crichtonis.coinVisualReceipt;
    ok(msg.flags.crichtonis.manualFlip);eq(r.flips.length,3);eq(r.autoSuccesses,0);
    eq(Array.from(msg.whisper??[]).join(','),game.user.id,'Manual flip must be addressed only to self');
    eq(mayAnimate(msg,game.user),true);
    stage=await waitFor(()=>stages(r.label).find(e=>!prior.has(e)),'Chat receipt did not reach board');
    assertStage(stage,r);await waitFor(()=>!stage.isConnected,'Chat board overlay did not clear');
   }finally{if(stage)stage.remove();}
  });
 }],
 ['Reduced-motion Dice So Nice setting falls back to native settled faces',async f=>{
  await withClientSettings({coinVisualMode:'dsn',coinReducedMotion:true},()=>withReceipt([1,0],async group=>{
   const msg=f.track(await ChatMessage.create({content:'Quench private DSN fallback',whisper:[game.user.id],flags:{crichtonis:{coinVisualReceipt:group}}}));
   eq(mayAnimate(msg,game.user),true);
   const stage=await waitFor(()=>stages(group.label)[0],'Native fallback missing');
   assertStage(stage,group);ok(stage.classList.contains('still'));await waitFor(()=>!stage.isConnected,'Fallback overlay did not clear');
  }));
 }],
 ['Native self-only chat receipt stays in chat when board visuals are disabled',async f=>{
  await withClientSettings({coinVisualMode:'off'},()=>withReceipt([0,1],async group=>{
   const msg=f.track(await ChatMessage.create({content:'Quench private coin receipt',whisper:[game.user.id],flags:{crichtonis:{coinVisualReceipt:group}}}));
   eq(mayAnimate(msg,game.user),true);await sleep(400);eq(stages(group.label).length,0);
  }));
 }]
]);
