import {registerDiceSoNiceHooks,animateDiceSoNice,ensureCometDice} from './comet-dsn.mjs';
import {COMET_THEMES,drawCoin,mayAnimate} from './comet-theme-presets.mjs';
import {CricDialogV2} from '../utils/dialog-v14.mjs';
const base=COMET_THEMES;
export const COIN_STYLES=Object.freeze({...base,
 rustmark:{...base.degenerate,label:'Rustmark',coin:'#986447',coinLight:'#EBC49D',coinDark:'#452C22'},
 scrapyard:{...base.survivalists,label:'Scrapyard Rivet',coin:'#75868B',coinLight:'#E0E4DF',coinDark:'#333C42'},
 counting:{...base.degenerate,label:'Counting Voice',coin:'#43504B',coinLight:'#D5B775',coinDark:'#222A27'},
 abyss:{...base.lost,label:'Abyssal Relic',coin:'#183D49',coinLight:'#C0DAD0',coinDark:'#122A30'},
 frostfire:{...base.wild,label:'Frostfire',coin:'#476C8F',coinLight:'#F4CBA0',coinDark:'#142F48'},
 starMetal:{...base.prime,label:'Star Metal',coin:'#B0C9D9',coinLight:'#FFFFFF',coinDark:'#39526B'},
 thunderhorse:{...base.survivalists,label:'Thunderhorse',coin:'#A9703E',coinLight:'#FFE3B1',coinDark:'#633B20'},
 dustwild:{...base.survivalists,label:'Dustwild',coin:'#B29C61',coinLight:'#F7E9BA',coinDark:'#614A28'},
 quartz:{...base.prime,label:'Quartz Carapace',coin:'#9FA8B0',coinLight:'#F9F4EC',coinDark:'#4B5E6B'},
 iodine:{...base.degenerate,label:'Iodine Smoke',coin:'#6E5076',coinLight:'#E8C9F0',coinDark:'#322339'},
 selenium:{...base.lost,label:'Selenium Shade',coin:'#47455D',coinLight:'#F2DAFF',coinDark:'#221E35'},
 tellurium:{...base.prime,label:'Tellurium Frost',coin:'#769CAA',coinLight:'#F0FCFF',coinDark:'#345063'},
 chitin:{...base.wild,label:'Chitin',coin:'#7B6445',coinLight:'#EBD9B1',coinDark:'#483627'},
 glider:{...base.survivalists,label:'Aether Glider',coin:'#819196',coinLight:'#D8F5F1',coinDark:'#435356'},
 gilded:{...base.lost,label:'Gilded Reliquary',coin:'#B58A38',coinLight:'#FFE4A4',coinDark:'#614113'}
});
const seen=new Set(),M='crichtonis';
export function receiptFor(roll,label='Coin check'){
 const flips=Array.isArray(roll?.flips)?roll.flips.filter(f=>f===0||f===1):[];
 if(!flips.length)return null;
 return {label,flips,autoSuccesses:Math.max(0,Number(roll.successes??0)-flips.reduce((a,b)=>a+b,0))};
}
export function registerCoinSettings(){
 const choices={match:'Match society theme',...Object.fromEntries(Object.entries(COIN_STYLES).map(([k,v])=>[k,v.label])),custom:'Custom finish'};
 for(const [k,v] of Object.entries({
  coinVisualMode:{name:'Coin visualization',type:String,choices:{off:'Off (chat only)',compact:'Compact',full:'Board toss',dsn:'Dice So Nice — match Crichtonis coin',dsnSettings:'Dice So Nice — use module appearance'},default:'full'},
  coinStyle:{name:'Decorative coin style',type:String,choices,default:'match'},
  coinCustomMetal:{name:'Custom coin base color',type:String,default:'#9A7145'},
  coinCustomLight:{name:'Custom coin highlight',type:String,default:'#F5E0AA'},
  coinCustomDark:{name:'Custom coin relief color',type:String,default:'#39281B'},
  coinReducedMotion:{name:'Reduced coin motion',type:Boolean,default:false},
  coinPromptSeen:{name:'Coin style selected',type:Boolean,default:false,config:false}
 })){
  const hints={coinVisualMode:'Choose native board, compact, chat-only or optional Dice So Nice visuals; results never change.',coinStyle:'Choose the visual finish independently of your character.',coinCustomMetal:'Hex color for the custom coin base.',coinCustomLight:'Hex color for the custom coin highlights.',coinCustomDark:'Hex color for the custom coin relief.',coinReducedMotion:'Show settled coin faces without animated tossing.'};
  game.settings.register(M,k,{scope:'client',config:true,hint:hints[k]??'',...v});
 }
}
function palette(){
 let k=game.settings.get(M,'coinStyle');if(k==='match')k=game.settings.get(M,'preset');if(k==='custom'){
  const valid=(v,f)=>/^#[a-f\d]{6}$/i.test(v)?v:f;
  return {...base.lost,coin:valid(game.settings.get(M,'coinCustomMetal'),'#9A7145'),coinLight:valid(game.settings.get(M,'coinCustomLight'),'#F5E0AA'),coinDark:valid(game.settings.get(M,'coinCustomDark'),'#39281B')};
 }return COIN_STYLES[k]??base.lost;
}
function face(style,n){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;drawCoin(canvas,style,n);return canvas;
}
export function animateCoins(group){
 if(!group||!Array.isArray(group.flips)||group.flips.some(f=>f!==0&&f!==1)||!group.flips.length)return;
 const mode=game.settings.get(M,'coinVisualMode');if(mode==='off')return;
 const still=game.settings.get(M,'coinReducedMotion')||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const stage=document.createElement('div');stage.className='cric-coin-stage '+(mode==='compact'?'compact':'')+(still?' still':'');
 stage.setAttribute('role','status');stage.setAttribute('aria-label',group.label+': '+group.flips.map(f=>f?'Heads':'Tails').join(', '));
 const label=document.createElement('span');label.className='cric-coin-caption';label.textContent=group.label+' · '+group.flips.filter(Boolean).length+' heads · '+group.flips.filter(f=>!f).length+' tails'+(group.autoSuccesses?' · '+group.autoSuccesses+' automatic successes':'');stage.append(label);
 const style=palette(),n=Math.min(16,group.flips.length);
 for(let i=0;i<n;i++){
  const flip=group.flips[i],outer=document.createElement('div'),coin=document.createElement('div');
  outer.className='cric-coin-throw';coin.className='cric-coin-body';outer.style.setProperty('--i',i);outer.style.setProperty('--x',((i%4)-1.5)*120+'px');outer.style.setProperty('--y',(Math.floor(i/4)-Math.floor(n/8))*90+'px');coin.style.setProperty('--turn',(flip?1080:1260)+'deg');
  const heads=face(style,1),tails=face(style,0);heads.className='cric-coin-heads';tails.className='cric-coin-tails';coin.append(heads,tails);
  for(let j=0;j<4;j++){const edge=document.createElement('span');edge.className='cric-coin-edge';edge.style.transform='translateZ('+(-3+j*2)+'px)';edge.style.borderColor=style.coinDark;coin.append(edge)}
  outer.append(coin);stage.append(outer);
 }
 if(group.flips.length>n)label.textContent+=' · '+(group.flips.length-n)+' more in chat';
 document.body.append(stage);setTimeout(()=>stage.remove(),still?2000:3900);
}
async function displayCoins(group){
 const mode=game.settings.get(M,'coinVisualMode');
 const reduced=game.settings.get(M,'coinReducedMotion')||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 if(!reduced&&['dsn','dsnSettings'].includes(mode)){
  await ensureCometDice(COIN_STYLES);
  let key=game.settings.get(M,'coinStyle');if(key==='match')key=game.settings.get(M,'preset');
  // Arbitrary local custom colors are handled by the native renderer.
  if((mode==='dsnSettings'||key!=='custom')&&await animateDiceSoNice(group,mode==='dsnSettings'?null:(COIN_STYLES[key]?key:'lost')))return;
 }
 animateCoins(group);
}
export function registerCoinHooks(){
 registerDiceSoNiceHooks(COIN_STYLES);
 Hooks.on('createChatMessage',message=>{
  // Never use an independent network broadcast. Foundry must confirm content visibility.
  if(seen.has(message.id)||!mayAnimate(message,game.user))return;
  const groups=[message.flags?.crichtonis?.coinVisualReceipt,...(message.flags?.crichtonis?.coinDefenseReceipts??[])].filter(Boolean);if(!groups.length)return;
  if(seen.size>2000)seen.clear();seen.add(message.id);groups.forEach((g,i)=>setTimeout(()=>{if(mayAnimate(message,game.user)){void displayCoins(g)}},i*2500));
 });
}
export async function promptCoinStyle(){
 if(game.settings.get(M,'coinPromptSeen'))return;
 // Local Dialog, no persistent message, no disturbing other players; settings remain editable.
 const opts=[['match','Match society theme'],...Object.entries(COIN_STYLES).map(([k,v])=>[k,v.label])];
 const selected=await CricDialogV2.input({window:{title:'Choose your coin'},content:'<p>Every survivor leaves a mark. Choose the coin you wish to see when luck is put to the test. You may change it under Crichtonis settings.</p><label>Coin finish<select name="style">'+opts.map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>',ok:{label:'Keep this coin'},rejectClose:false});
 if(selected?.style&&opts.some(([k])=>k===selected.style))await game.settings.set(M,'coinStyle',selected.style);
 await game.settings.set(M,'coinPromptSeen',true);
}
