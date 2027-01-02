// Optional presentation adapter. No module code or assets are bundled.
const registered=new WeakSet(),pending=new WeakMap(),installed=new WeakMap();
export const coinSystemId=key=>'crichtonis-coin-'+key;
export function settledCoinData(group,style=null){
 if(!Array.isArray(group?.flips)||!group.flips.length||group.flips.some(v=>v!==0&&v!==1))return null;
 return {throws:[{dice:group.flips.map(result=>({result,resultLabel:result?'H':'T',type:'dc',vectors:[],options:style?{appearance:{system:coinSystemId(style), material:'metal'}}:{}}))}]};
}
export async function registerCometDice(dice3d,styles,DiceSystem){
 if(!dice3d||registered.has(dice3d)||typeof DiceSystem!=='function')return false;
 const completed=installed.get(dice3d)??new Set();installed.set(dice3d,completed);
 for(const [key,style] of Object.entries(styles)){
  if(completed.has(key))continue;
  const id=coinSystemId(key),root='systems/crichtonis/assets/coins/'+key;
  const system=new DiceSystem(id,style.label,'default','Crichtonis coins');
  system.setPicture?.(root+'-heads.png');
  if(!completed.has(key+':system')){await dice3d.addSystem(system);completed.add(key+':system');}
  await dice3d.addDicePreset({type:'dc',labels:[root+'-tails.png',root+'-heads.png'],values:{min:0,max:1},system:id},'d2');
  completed.add(key);
 }
 registered.add(dice3d);return true;
}
export async function ensureCometDice(styles,dice3d=game.dice3d){
 if(!game.modules?.get('dice-so-nice')?.active||!dice3d||typeof dice3d.addSystem!=='function'||typeof dice3d.addDicePreset!=='function')return false;
 if(registered.has(dice3d))return true;
 if(pending.has(dice3d))return pending.get(dice3d);
 const task=(async()=>{try{const {DiceSystem}=await import('/modules/dice-so-nice/api.js');await registerCometDice(dice3d,styles,DiceSystem);return registered.has(dice3d);}catch(error){console.warn('Crichtonis | optional coin packs unavailable',error);return false;}})();
 pending.set(dice3d,task);try{return await task;}finally{pending.delete(dice3d);}
}
export function registerDiceSoNiceHooks(styles){
 Hooks.on('diceSoNiceReady',api=>void ensureCometDice(styles,game.dice3d??(api?.addSystem?api:null)));
 Hooks.once('ready',()=>{void ensureCometDice(styles);for(const delay of [1000,3000,6000])setTimeout(()=>void ensureCometDice(styles),delay);});
}
export async function animateDiceSoNice(group,style){
 if(!game.modules?.get('dice-so-nice')?.active||!game.dice3d?.show||!registered.has(game.dice3d))return false;
 const data=settledCoinData(group,style);if(!data)return false;
 try{return await game.dice3d.show(data,game.user,false,null,false)===true;}
 catch(error){console.warn('Crichtonis | optional coin display',error);return false;}
}
