import {activeWM,setDocumentOwnership as setOwnership} from './comet-integrity.mjs';
import {storagePolicy,validateStoragePolicy,allowedStorage,storageWeight} from './comet-storage-policy.mjs';
import {bulkTransferDialog,eligibleWorldInventories} from './comet-storage-operations.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
import {actorKey,resolveActor,sameActor} from './comet-token-instances.mjs';
import {requireWM,inventoryManifest,transferable,executeTransfer,exactQuote,explicitValue,multiplyDecimal,balance,CURRENCIES,amountOf,whole,projectLoad,reconcileInventoryReceipt} from './comet-inventory-transactions.mjs';
import {CometCampaignService} from './comet-campaign-service.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??''));
const flags=(d,k)=>d?.getFlag?.('crichtonis',k)??d?.flags?.crichtonis?.[k];
const collection=c=>Array.from(c??[]);
const scene=()=>globalThis.canvas?.scene;
const curName=k=>k==='tc'?'TC':k==='plumes'?'Plumes':'Nibs';
const select=(name,options)=>'<select name="'+name+'">'+options.map(([v,l])=>'<option value="'+e(v)+'">'+e(l)+'</option>').join('')+'</select>';
const root=html=>html?.querySelector?html:html?.[0];
const safe=fn=>async ev=>{ev?.preventDefault?.();ev?.stopPropagation?.();try{await fn()}catch(err){console.error('Crichtonis | inventory',err);ui.notifications.warn(err.message??String(err))}};
export function defeatedToken(token){
 if(!token?.actor||token.actorLink&&token.actor.type==='npc')return false; // do not loot a shared NPC prototype
 const m=flags(token,'cometDefeated');
 if(m?.state==='dead'||m?.state==='unconscious')return true;

 return collection(token.actor.statuses).some(s=>['dead','unconscious','crichtonis.dead','crichtonis.unconscious'].includes(String(s).toLowerCase()));
}
function isContainer(d){return d?.documentName==='Note'&&!!flags(d,'cometContainer')?.actorId}
function boardKey(d,market=false){return market?'cometVendorBoard':'cometLoot'}
const closedBoard=()=>({open:false,entries:[],revision:foundry.utils.randomID()});
function restrictedView(d){const j=game.journal.get(flags(d,'cometContainerViewId'));return j&&flags(j,'cometRestrictedContainer')===d.uuid?j:null;}
function board(d,market=false){
 if(!market&&isContainer(d)&&flags(d,'cometContainerMode')==='restricted'){
  const j=restrictedView(d);return j&&(game.user.isGM||j.testUserPermission(game.user,'OBSERVER'))?flags(j,'cometLoot')??closedBoard():closedBoard();
 }
 return flags(d,boardKey(d,market))??{open:false,entries:[],revision:''};
}
async function setBoard(d,next,market=false){
 if(market){
  if(d.actorLink&&flags(d.actor,'cometSettlementVendor')){
   for(const sc of collection(game.scenes))for(const t of collection(sc.tokens)){
    if(t.uuid!==d.uuid&&t.actorLink&&t.actorId===d.actorId&&flags(t,'cometVendorBoard')?.open)await t.setFlag('crichtonis','cometVendorBoard',closedBoard());
   }
  }
  return d.setFlag('crichtonis',boardKey(d,true),next);
 }
 if(!isContainer(d))return d.setFlag('crichtonis',boardKey(d,market),next);
 const a=getSourceActor(d);if(!a)throw Error('Backing inventory missing.');
 const p=storagePolicy(a);
 if(next.open&&(p.locked||p.archived||p.mode==='private'))throw Error('Unlock and allow access before publishing stock.');
 let j=restrictedView(d);
 if(p.mode==='restricted'){
  await d.setFlag('crichtonis','cometLoot',closedBoard()); // no restricted inventory on the scene document
  if(!j){j=await JournalEntry.create({name:'Restricted container — '+(d.text??a.name),ownership:{default:0},flags:{crichtonis:{cometRestrictedContainer:d.uuid}},pages:[{name:'Access',type:'text',text:{format:1,content:'<p>Use the scene Loot marker to request released items.</p>'}}]});if(!j)throw Error('Access journal creation failed.');await d.setFlag('crichtonis','cometContainerViewId',j.id);}
  await setOwnership(j,{default:0});await j.setFlag('crichtonis','cometLoot',next);
  await d.setFlag('crichtonis','cometContainerMode','restricted');
  if(next.open)await setOwnership(j,{default:0,...Object.fromEntries(p.users.map(u=>[u,2]))});
  return;
 }
 if(j){await setOwnership(j,{default:0});await j.setFlag('crichtonis','cometLoot',closedBoard());}
 await d.setFlag('crichtonis','cometContainerMode',p.mode);
 return d.setFlag('crichtonis','cometLoot',next);
}
export function canLootContainer(d,user){
 if(!isContainer(d))return true;
 // Only the active WM can resolve authoritative backing policy; players see the permitted publication.
 const a=getSourceActor(d);
 if(game.user?.isGM&&a)return allowedStorage(storagePolicy(a),user);
 if(user?.isGM)return false;
 if(flags(d,'cometContainerMode')==='private'||flags(d,'cometContainerLocked'))return false;
 if(flags(d,'cometContainerMode')==='restricted'){const j=restrictedView(d);return !!j?.testUserPermission(user,'OBSERVER');}
 return true;
}
function sourceEligible(d,market=false){
 if(market)return d?.documentName==='Token'&&!!d.actor?.system?.vendor?.enabled&&!defeatedToken(d);
 return isContainer(d)||d?.documentName==='Token'&&defeatedToken(d);
}
function getSourceActor(d){
 if(isContainer(d)){const a=game.actors.get(flags(d,'cometContainer').actorId);return a&&flags(a,'cometContainerBacking')?.noteUuid===d.uuid?a:null;}
 return d?.actor??null;
}
function publicSources(market=false){
 const sc=scene();if(!sc)return [];
 const parts=[...collection(sc.tokens),...(!market?collection(sc.notes):[])];
 return parts.filter(d=>(game.user?.isGM||!d.hidden)&&(!market||d.documentName==='Token')&&(game.user?.isGM||d.object?.isVisible===true||collection(game.user.targets).some(t=>t.document?.uuid===d.uuid)||collection(canvas.tokens?.controlled).some(t=>t.document?.uuid===d.uuid))&&(sourceEligible(d,market)||!market&&isContainer(d)));
}
function ownedRecipients(){
 const selected=collection(canvas.tokens?.controlled).map(t=>t.actor).filter(Boolean),world=collection(game.actors).filter(a=>a.type==='character'),all=[...selected,...world];
 return [...new Map(all.filter(a=>a.type==='character'&&(game.user.isGM||a.isOwner)&&!flags(a,'cometContainerBacking')).map(a=>[actorKey(a),a])).values()];
}
function validRequester(user,actor){return !!user&&!!actor&&(user.isGM||actor.testUserPermission?.(user,'OWNER'))&&actor.type==='character'}
function publicManifest(actor,market){
 const rows=inventoryManifest(actor).filter(r=>!market||actor.items.get(r.id)?.system?.economy?.saleable!==false).map(r=>({...r,kind:'item',unitTC:market?r.unitTC:undefined}));
 if(!market)for(const k of CURRENCIES){const n=balance(actor,k);if(whole(n)&&n>0)rows.push({kind:'currency',id:k,name:curName(k),qty:n,quality:''})}
 return rows;
}
function getEntry(d,id,kind,market){return board(d,market).entries?.find(r=>r.kind===kind&&r.id===id)}
export async function publishSource(d,market=false){
 requireWM();if(!sourceEligible(d,market))throw Error('Mark the independent token Dead or Unconscious (or choose a container / vendor).');
 const a=getSourceActor(d);if(!a)throw Error('Backing inventory missing.');
 if(!market&&isContainer(d)){const p=storagePolicy(a);if(p.locked||p.archived||p.mode==='private')throw Error('Unlock the container and configure public or restricted access first.');}
 const rows=publicManifest(a,market),existing=board(d,market);
 const selected=await new Promise(resolve=>{
  const content='<form><p>Only checked, WM-confirmed actual stock is shared; recommendations are never automatically added. Confirm the amount available for each row. Existing item condition and quality are retained.</p><div style="max-height:55vh;overflow:auto">'+rows.map((r,i)=>'<label><input name="pick'+i+'" type="checkbox"> '+e(r.name)+' — '+e(r.quality)+' · '+r.qty+' available'+(market?' · '+e(r.unitTC||'WM price')+' TC base':'')+'</label><label>Published quantity<input name="qty'+i+'" type="number" min="1" max="'+r.qty+'" step="1" value="'+r.qty+'"></label>').join('')+'</div></form>';
  import('../utils/dialog-v14.mjs').then(({showCricDialog})=>showCricDialog({title:market?'Publish vendor stock':'Release approved loot',content,buttons:{publish:{label:'Publish selected',callback:h=>{const f=h[0].querySelector('form');resolve(rows.flatMap((r,i)=>f.elements['pick'+i].checked?[{...r,qty:Number(f.elements['qty'+i].value)}]:[]))}},closeBoard:{label:'Close access',callback:()=>resolve([])},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
 });
 if(selected===null)return;
 if(!sourceEligible(d,market)||selected.some(r=>!whole(r.qty)||r.qty<=0||!publicManifest(a,market).some(x=>x.id===r.id&&x.kind===r.kind&&x.qty>=r.qty)))throw Error('Actual stock changed. Review before publishing.');
 const next={open:selected.length>0,entries:selected,revision:foundry.utils.randomID(),by:game.user.id,at:Date.now(),name:d.name??d.text??a.name};
 await setBoard(d,next,market);
 ui.notifications.info(selected.length?'Published approved inventory.':'Access closed.');
}
function requireDefeatableToken(token){
 requireWM();
 if(!token?.actor||token.actorLink&&token.actor.type==='npc')throw Error('Select an independent adversary token; do not expose a shared NPC prototype.');
}
// Designation is independent of HP and never generates inventory. Apply native
// statuses before recording the token flag, so a failed effect cannot publish
// a new token flag. The caller never opens the publication dialog after an error.
// Reapplying a state is safe.
export async function setDefeatedState(token,state){
 requireDefeatableToken(token);
 if(!['dead','unconscious','active'].includes(state))throw Error('Invalid defeated designation.');
 const actor=token.actor;
 if(typeof actor.toggleStatusEffect!=='function')throw Error('Native status effect API unavailable.');
 const others=['dead','unconscious'].filter(status=>status!==state);
 if(state!=='active')await actor.toggleStatusEffect(state,{active:true,overlay:true});
 for(const status of others){
  await actor.toggleStatusEffect(status,{active:false,overlay:false});
  const stale=Array.from(actor.effects??[]).filter(e=>e.statuses?.has?.(status)).map(e=>e.id);
  if(stale.length)await actor.deleteEmbeddedDocuments('ActiveEffect',stale);
 }
 if(state==='active')await token.setFlag('crichtonis','cometLoot',closedBoard());
 await token.setFlag('crichtonis','cometDefeated',{state,by:game.user.id,at:Date.now()});
 return state;
}
export async function markDefeated(token=globalThis.canvas?.tokens?.controlled?.[0]?.document){
 requireDefeatableToken(token);
 const v=await readForm('Defeated token designation','<form><p>This is an explicit WM annotation, not automatic death or unconsciousness based on HP. Marking a token does not generate gear, currency or rewards.</p><label>State'+select('state',[['dead','Dead'],['unconscious','Unconscious'],['active','Active / not lootable']])+'</label></form>',['state']);
 if(!v)return;
 await setDefeatedState(token,v.state);
 if(v.state==='active')return;
 if(await confirmCricDialog({title:'Release actual gear?',content:'<p>Choose carried inventory or named currency to make available. Recommended drops remain notes only.</p>'}))return publishSource(token);
}
export async function createContainer({name,x,y,elevation=0,texture='systems/crichtonis/assets/icons/defaults/items/gear/gear.svg',level='',sourceRef='WM-designated'}){
 requireWM();const sc=scene();if(!sc||typeof name!=='string'||!name.trim()||![x,y,elevation].every(Number.isFinite))throw Error('Name, position and elevation required in the current scene.');
 const id=foundry.utils.randomID(),label=name.trim();
 // Actual storage is a WM-private actor. A map pin links only to a public, non-secret interaction note.
 const actor=await Actor.create({name:'Container — '+label,type:'npc',ownership:{default:0},flags:{crichtonis:{cometContainerBacking:{id,scene:sc.uuid,state:'prepared'},cometStoragePolicy:{mode:'public',locked:false,capacity:null,users:[]},cometKeepLinked:true}}});
 if(!actor)throw Error('Container inventory could not be created.');
 let journal,note;
 try{
  journal=await JournalEntry.create({name:'Loot — '+label,ownership:{default:2},flags:{crichtonis:{cometContainerJournal:{id,scene:sc.uuid}}},pages:[{name:label,type:'text',text:{format:1,content:'<p>'+e(label)+'</p><p>Use the Loot button to request the items the WasteMaster has released. An empty or closed container grants nothing.</p>'}}]});
  if(!journal)throw Error('Container journal creation failed.');
  [note]=await sc.createEmbeddedDocuments('Note',[{entryId:journal.id,x,y,elevation,text:'Loot — '+label,iconSize:40,texture:{src:texture},global:false,flags:{crichtonis:{cometContainer:{id,actorId:actor.id,label,sourceRef,level},cometLoot:{open:false,entries:[],revision:foundry.utils.randomID()}}}}]);
  if(!note)throw Error('Container marker creation failed.');
  await actor.setFlag('crichtonis','cometContainerBacking',{id,scene:sc.uuid,noteUuid:note.uuid,state:'ready'});
  await journal.setFlag('crichtonis','cometContainerJournal',{id,scene:sc.uuid,noteUuid:note.uuid});
  return {actor,note,journal};
 }catch(err){
  // Do not destroy documents or inventory on partial failure. WM can see the prepared backing actor.
  await actor.setFlag('crichtonis','cometContainerBacking',{id,scene:sc.uuid,noteUuid:note?.uuid??'',journalUuid:journal?.uuid??'',state:'needs-reconciliation',error:String(err.message??err)});
  throw err;
 }
}
export async function designateContainer(){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');const sc=scene();if(!sc)return ui.notifications.warn('Open a scene before designating a container.');
 const selected=canvas.tiles?.controlled?.[0]??canvas.drawings?.controlled?.[0]??canvas.tokens?.controlled?.[0],p=selected?.center??{x:sc.width/2||100,y:sc.height/2||100};
 const v=await readForm('Designate lootable container','<form><p>Select a tile/image/drawing or enter a scene position. This creates a native clickable map pin and WM-private inventory. Open the backing inventory and drag source items into it. Existing owned items must be transferred, not copied.</p><label>Container name<input name="name" value="Crate"></label><label>X (scene pixels)<input name="x" type="number" value="'+e(p.x)+'"></label><label>Y (scene pixels)<input name="y" type="number" value="'+e(p.y)+'"></label><label>Elevation<input name="z" type="number" value="'+e(selected?.document?.elevation??0)+'"></label><label>Icon/image path<input name="texture" value="systems/crichtonis/assets/icons/defaults/items/gear/gear.svg"></label></form>',['name','x','y','z','texture']);
 if(!v||!v.name.trim()||[v.x,v.y,v.z].some(x=>x===''))return;
 const c=await createContainer({name:v.name,x:Number(v.x),y:Number(v.y),elevation:Number(v.z),texture:v.texture.trim()||'systems/crichtonis/assets/icons/defaults/items/gear/gear.svg'});
 c.actor.sheet.render({force:true});ui.notifications.info('Drag compendium/ world Item templates into this private inventory, then publish chosen stock.');
}
async function chooseSource(market=false){
 const sources=publicSources(market);
 if(!sources.length){ui.notifications.info(market?'No accessible vendor token in this scene.':'No visible loot marker or defeated token in this scene.');return null;}
 const target=collection(game.user.targets).map(t=>t.document).find(d=>sources.some(x=>x.uuid===d.uuid));
 const v=await readForm(market?'Trade with a vendor':'Loot scene','<form><label>Source'+select('source',sources.sort((a,b)=>(b.uuid===target?.uuid)-(a.uuid===target?.uuid)).map(d=>[d.uuid,(d.name??d.text??'Container')+(board(d,market).open?' — available':' — closed')]))+'</label></form>',['source']);
 return v?sources.find(d=>d.uuid===v.source):null;
}
export async function manageContainers(){
 requireWM();const d=await chooseSource();if(!d)return;
 const host=getSourceActor(d),p=isContainer(d)&&host?storagePolicy(host):null;
 const status=p?'<p>'+storageWeight(host).toFixed(2)+' / '+e(p.capacity??'unconfirmed')+' lb · '+e(p.mode)+' · '+(p.locked?'locked':'unlocked')+(p.archived?' · archived':'')+'</p>':'';
 const v=await readForm('Manage loot — '+(d.name??d.text),'<form>'+status+'<p>Open actual inventory to review gear, quality and currency. Publish selected quantities or close access. No reward is generated by defeat.</p><label>Operation'+select('mode',[['inventory','Open actual inventory'],['publish','Publish/revise accessible inventory'],['deposit','Move an owned item into container'],['bulkIn','Bulk deposit'],['bulkOut','Bulk withdrawal'],['policy','Capacity, lock and access'],['location','Rename / move marker'],['archive','Archive / restore empty container'],['mark','Change defeated designation']])+'</label></form>',['mode']);
 if(!v)return;
 if(v.mode==='mark'&&d.documentName==='Token')return markDefeated(d);
 if(v.mode==='publish')return publishSource(d);
 const a=getSourceActor(d);if(!a)throw Error('Backing inventory unavailable.');
 if(v.mode==='inventory')return a.sheet.render({force:true});
 if(v.mode==='deposit'&&isContainer(d)){await setBoard(d,closedBoard());return depositDialog(d);}
 if(isContainer(d)&&v.mode==='policy')return editContainerPolicy(d,a);
 if(isContainer(d)&&v.mode==='location')return moveContainer(d,a);
 if(isContainer(d)&&v.mode==='archive')return archiveContainer(d,a);
 if(isContainer(d)&&['bulkIn','bulkOut'].includes(v.mode))return containerBulk(d,a,v.mode==='bulkOut');
}
async function depositDialog(d){
 const a=getSourceActor(d),actors=[...new Map(collection(canvas.tokens?.controlled).map(t=>[actorKey(t.actor),t.actor]).filter(([k,x])=>k&&x&&!sameActor(x,a))).values()];
 if(!actors.length)throw Error('Select the token whose carried item is being deposited, then reopen the marker.');
 const v=await readForm('Move actual inventory to container','<form><label>Source'+select('actor',actors.map(x=>[actorKey(x),x.name]))+'</label></form>',['actor']);if(!v)return;
 const source=actors.find(x=>actorKey(x)===v.actor),rows=inventoryManifest(source);
 const w=await readForm('Deposit — '+source.name,'<form><label>Item'+select('item',rows.map(r=>[r.id,r.name+' × '+r.qty+' ('+r.quality+')']))+'</label><label>Quantity<input name="qty" type="number" min="1" step="1" value="1"></label></form>',['item','qty']);if(!w)return;
 return executeTransfer({source,destination:a,itemId:w.item,qty:Number(w.qty),requestId:foundry.utils.randomID(),reason:'WM-designated scene deposit'});
}
async function postRequest(req){
 const users=collection(game.users).filter(u=>u.isGM).map(u=>u.id);
 if(!users.length)throw Error('No WasteMaster account is available.');
 return ChatMessage.create({whisper:users,content:'<p>'+e(req.mode==='loot'?'Loot request':req.mode==='buy'?'Purchase request':'Sale request')+' — '+e(req.display)+'. The WM verifies access, quantity, ownership, offer and capacity.</p>',flags:{crichtonis:{cometInventoryRequest:req}}});
}
export const lootDialogTitle=name=>'Loot — '+String(name??'Container').replace(/^(?:Loot\s*[—–-]\s*)+/i,'');
export async function openLoot(d=null){
 d??=await chooseSource();if(!d||!sourceEligible(d))return;
 if(!game.user.isGM&&(!publicSources().some(x=>x.uuid===d.uuid)||!canLootContainer(d,game.user)))throw Error('Select a visible source for which you have access; ask the WM about locked or restricted containers.');
 const b=board(d);
 if(!b.open||!b.entries?.length){
  if(activeWM())return publishSource(d);
  ui.notifications.info('No loot has been released. Ask the WM to inspect this source.');return;
 }
 const recipients=ownedRecipients();if(!recipients.length)throw Error('Select or own a character.');
 const v=await readForm(lootDialogTitle(b.name??d.name??d.text),'<form><p>Choose a released quantity and recipient. The WasteMaster confirms reach and access before transfer.</p><label>Loot'+select('entry',b.entries.map(r=>[r.kind+':'+r.id,r.name+' × '+r.qty+(r.quality?' ('+r.quality+')':'')]))+'</label><label>Quantity<input name="qty" type="number" min="1" step="1" value="1"></label><label>Recipient'+select('recipient',recipients.map(a=>[actorKey(a),a.name]))+'</label></form>',['entry','qty','recipient']);
 if(!v)return;
 const row=b.entries.find(r=>r.kind+':'+r.id===v.entry),qty=Number(v.qty);
 if(!row||!whole(qty)||qty<=0||qty>row.qty)throw Error('Choose an available quantity.');
 const req={mode:'loot',source:d.uuid,recipient:v.recipient,kind:row.kind,item:row.id,qty,revision:b.revision,display:row.name+' × '+qty,scene:scene().uuid};
 if(activeWM())return reviewRequest(req,game.user,foundry.utils.randomID());
 return postRequest(req);
}
export async function openMarket(d=null){
 d??=await chooseSource(true);if(!d||!sourceEligible(d,true))return;
 if(!game.user.isGM&&!publicSources(true).some(x=>x.uuid===d.uuid))throw Error('Select a visible vendor token.');
 const b=board(d,true),recipients=ownedRecipients();if(!recipients.length)throw Error('Select or own a character.');
 if(!b.open&&activeWM()){if(await confirmCricDialog({title:'Open shop?',content:'<p>Publish current vendor stock first?</p>'}))return publishSource(d,true);return;}
 if(!b.open)return ui.notifications.info('Vendor has not opened stock for trading.');
 const v=await readForm('Vendor — '+(b.name??d.name),'<form><p>Prices shown are source base valuations only. Actual price, named currency, change or negotiated remainder are approved by the WM. No automatic conversion.</p><label>Character'+select('recipient',recipients.map(a=>[actorKey(a),a.name]))+'</label><label>Trade'+select('mode',[['buy','Buy from vendor'],['sell','Sell carried item']])+'</label></form>',['recipient','mode']);if(!v)return;
 const a=recipients.find(x=>actorKey(x)===v.recipient);
 const rows=v.mode==='buy'?b.entries:inventoryManifest(a).filter(r=>a.items.get(r.id)?.system?.economy?.saleable!==false).map(r=>({...r,kind:'item'}));
 const w=await readForm(v.mode==='buy'?'Choose stock':'Offer carried item','<form><label>Item'+select('item',rows.map(r=>[r.id,r.name+' × '+r.qty+' · '+(r.quality||'')+' · '+(r.unitTC||'WM quote')+' TC base']))+'</label><label>Quantity<input type="number" min="1" step="1" name="qty" value="1"></label></form>',['item','qty']);if(!w)return;
 const row=rows.find(r=>r.id===w.item),qty=Number(w.qty);if(!row||!whole(qty)||qty<=0||qty>row.qty)throw Error('Choose available stock.');
 const req={mode:v.mode,source:d.uuid,recipient:v.recipient,kind:'item',item:row.id,qty,revision:b.revision,display:row.name+' × '+qty,scene:scene().uuid};
 if(activeWM())return reviewRequest(req,game.user,foundry.utils.randomID());
 return postRequest(req);
}
async function reviewRequest(req,user,id){
 requireWM();
 if(!['loot','buy','sell'].includes(req?.mode)||!whole(req.qty)||req.qty<=0||!['item','currency'].includes(req.kind)||req.mode!=='loot'&&req.kind!=='item')throw Error('Invalid request.');
 const [d,recipient]=await Promise.all([fromUuid(req.source).catch(()=>null),resolveActor(req.recipient)]);
 const market=req.mode!=='loot';
 if(!d||d.parent?.uuid!==req.scene||scene()?.uuid!==req.scene||!validRequester(user,recipient)||!sourceEligible(d,market)||!market&&!canLootContainer(d,user)||!board(d,market).open)throw Error('Scene, access or requester ownership changed. Do not apply request.');
 const host=getSourceActor(d);if(!host||sameActor(host,recipient))throw Error('Invalid inventory source.');
 const src=req.mode==='sell'?recipient:host,dst=req.mode==='sell'?host:recipient;
 const item=req.kind==='item'?src.items.get(req.item):null;
 const version=i=>JSON.stringify([i?.name,i?.type,i?.system?.quality,i?.system?.itemHealth,i?.system?.economy,i?.system?.value]);const itemVersion=version(item),vendorVersion=JSON.stringify(host.system?.vendor??{});
 const available=()=>{const b=board(d,market),row=getEntry(d,req.item,req.kind,market);return sourceEligible(d,market)&&(market||canLootContainer(d,user))&&b.open&&b.revision===req.revision&&(!item||version(src.items.get(req.item))===itemVersion)&&(!market||JSON.stringify(host.system?.vendor??{})===vendorVersion)&&validRequester(user,recipient)&&(req.mode==='sell'||row&&row.qty>=req.qty&&(!item||(row.quality??'')===(item.system?.quality??'')&&Number(row.hp??0)===Number(item.system?.itemHealth??0)&&(!market||(row.unitTC??'')===explicitValue(item))))&&(item?transferable(src.items.get(req.item),src)&&amountOf(src.items.get(req.item))>=req.qty:req.kind==='currency'&&!market&&CURRENCIES.includes(req.item)&&balance(src,req.item)>=req.qty);};
 if(!available()||market&&item?.system?.economy?.saleable===false)throw Error('Published stock changed, item is not available, or requested quantity is no longer available.');
 const name=item?.name??curName(req.item),load=projectLoad(recipient,{item,qty:item?(req.mode==='sell'?-req.qty:req.qty):0,currency:item?null:req.item,coins:item?0:req.qty});
 let suggested=market?exactQuote(item,host,req.mode,req.qty):null;
 const accepted=collection(host.system?.vendor?.currenciesAccepted).map(s=>String(s).toLowerCase()).filter(k=>CURRENCIES.includes(k));
 const v=await readForm('WM approval — '+req.mode,'<form><p>'+e(user.name??user.id)+' requests '+e(req.qty)+' × '+e(name)+' ('+e(item?.system?.quality??'')+') from '+e(src.name)+' → '+e(dst.name)+'. Projected personal load before payment: '+load.carried.toFixed(2)+' / '+load.capacity+' lb, '+e(load.label)+'.</p>'+(market?'<p>Exact source valuation with configured modifier: '+e(suggested??'WM quote needed')+' TC. No automatic rounding or exchange conversion. Confirm exact total separately from integral physical currency received; any difference or other goods/change/credit must be expressly negotiated.</p><label>Locked total valuation (TC equivalent)<input name="quote" value="'+e(suggested??'')+'"></label><label>Payment denomination'+select('currency',[...accepted.map(k=>[k,curName(k)]),['none','Negotiated goods / credit / no coins']])+'</label><label>Physical units paid<input name="amount" type="number" step="1" min="0" value="0"></label><label>Settlement terms, remainder / change or explicitly confirmed alternate currency<textarea name="terms"></textarea></label>':'')+'<label><input name="access" type="checkbox"> Confirm visibility/reach, ownership, source availability and actual transfer</label><label><input name="overload" type="checkbox"> Confirm D126a overload if applicable (WM determines possible movement above 200%)</label><label>WM reason / source<textarea name="reason"></textarea></label></form>',['access','overload','reason','quote','currency','amount','terms']);
 if(!v?.access||!v.reason.trim())return null;
 let settlement=null;
 if(market){
  const quoted=multiplyDecimal(v.quote,1),n=Number(v.amount);
  if(v.amount===''||!whole(n)||!v.terms.trim()||n>0&&!accepted.includes(v.currency)||v.currency==='none'&&n!==0)throw Error('Specify locked exact value, accepted denomination, whole units and settlement terms.');
  settlement={quote:quoted,currency:v.currency==='none'?null:v.currency,amount:n,note:v.terms};
  if(v.currency==='tc'&&Number(quoted)!==n&&!await confirmCricDialog({title:'Explicit nonmatching TC settlement',content:'<p>Exact quote: '+e(quoted)+' TC; actual physical TC: '+n+'. Confirm the separately recorded remainder/change/credit, not a rounded price.</p>'}))return null;
 }
 if(!await confirmCricDialog({title:'Commit transfer?',content:'<p>'+e(req.qty)+' × '+e(name)+' from '+e(src.name)+' to '+e(dst.name)+(settlement?' — '+e(settlement.amount)+' '+e(settlement.currency??'physical coins; negotiated terms'):'')+'. A receipt will prevent replay. Confirm all specified quantities.</p>'}))return null;
 return executeTransfer({source:src,destination:dst,itemId:item?req.item:null,currency:item?null:req.item,qty:req.qty,requestId:id,reason:v.reason,settlement,acceptOverload:v.overload,validate:available,preserveContainerPublication:!market&&isContainer(d),after:async()=>{
  if(req.mode!=='sell'){const b=board(d,market);if(b.revision!==req.revision)throw Error('Source publication changed during transfer. Reconcile before further transfers.');const entries=b.entries.map(r=>r.id===req.item&&r.kind===req.kind?{...r,qty:r.qty-req.qty}:r).filter(r=>r.qty>0);await setBoard(d,{...b,entries,open:market?true:entries.length>0},market);}
  // A sale increases actual vendor stock, but is not automatically offered for resale.
 }});
}
export async function inventoryInbox(){
 requireWM();const j=await CometCampaignService.campaignJournal(),receipts=j.getFlag('crichtonis','cometInventoryReceipts')??{},closed=j.getFlag('crichtonis','cometInventoryDismissed')??{};
 const msgs=collection(game.messages).filter(m=>m.flags?.crichtonis?.cometInventoryRequest&&!receipts[m.id]&&!closed[m.id]);
 if(!msgs.length)return ui.notifications.info('No pending loot or market requests.');
 const v=await readForm('Loot and trading inbox','<form><label>Request'+select('id',msgs.map(m=>[m.id,(m.author?.name??'Unknown')+' — '+String(m.content??'').replace(/<[^>]*>/g,' ').slice(0,150)]))+'</label><label>Action'+select('mode',[['review','Review and approve actual stock'],['dismiss','Decline request']])+'</label><label>Reason for dismissal<textarea name="note"></textarea></label></form>',['id','mode','note']);
 if(!v)return;
 const m=msgs.find(m=>m.id===v.id);if(!m||!m.author)throw Error('Request author no longer available.');
 if(v.mode==='dismiss'){if(!v.note.trim())throw Error('Give a reason.');await j.setFlag('crichtonis','cometInventoryDismissed',{...closed,[m.id]:{reason:v.note,by:game.user.id,at:Date.now()}});return;}
 return reviewRequest(m.flags.crichtonis.cometInventoryRequest,m.author,m.id);
}
export async function manageVendors(){
 requireWM();const d=await chooseSource(true);if(!d)return;
 const v=await readForm('Manage vendor stock','<form><label>Action'+select('action',[['inventory','Open actual vendor inventory'],['publish','Publish selected stock'],['trade','Approve direct trade']])+'</label></form>',['action']);if(!v)return;
 if(v.action==='inventory')return d.actor.sheet.render({force:true});
 if(v.action==='publish')return publishSource(d,true);
 return openMarket(d);
}
export async function closeStoredContainer(actor){
 requireWM();const ref=flags(actor,'cometContainerBacking')?.noteUuid;if(!ref)return;
 const d=await fromUuid(ref).catch(()=>null);if(d&&getSourceActor(d)?.id===actor.id&&board(d).open)await setBoard(d,closedBoard());
}
export async function inventoryRecovery(){
 requireWM();const j=await CometCampaignService.campaignJournal(),records=Object.values(j.getFlag('crichtonis','cometInventoryReceipts')??{}).filter(r=>['prepared','source-debited','settlement-debited','destination-credited','needs-reconciliation'].includes(r.state));
 if(!records.length)return ui.notifications.info('No incomplete inventory receipts.');
 const v=await readForm('Review incomplete inventory receipts','<form><p>Read source and destination, reconstruct actual debits/credits from the private receipt, and manually correct if necessary. Never replay a receipt. This operation ONLY marks the inspected outcome reconciled.</p><label>Receipt'+select('id',records.map(r=>[r.id,r.state+' — '+r.itemName+' × '+r.quantity+' '+r.source+' → '+r.destination]))+'</label><label><input type="checkbox" name="confirmed"> I inspected actual inventory, currency and published amounts and applied any needed correction</label><label>Actual correction / outcome<textarea name="note"></textarea></label></form>',['id','note','confirmed']);if(v?.confirmed&&v.note.trim())return reconcileInventoryReceipt(v.id,v.note);
}
let armedDrop=null;
export function armItemDrop(){
 requireWM();const sc=scene();if(!sc)return ui.notifications.warn('Open a scene before arming an Item drop.');
 if(armedDrop?.sceneId===sc.id){armedDrop=null;return ui.notifications.info('Container Item drop canceled.');}
 armedDrop={sceneId:sc.id,userId:game.user.id};ui.notifications.info('Item drop armed for this scene. Drag one Item onto the canvas. Click this tool again to cancel.');
}
export function populateContainerSceneControls(controls, isGM=game.user?.isGM){
  if(Array.isArray(controls))return;
  const tool=(name,title,icon,fn,order)=>({name,title,icon,order,button:true,visible:true,onChange:safe(fn)});
  const loot=tool('cometLootPlayer','Loot visible marker / defeated token','fas fa-box-open',()=>openLoot(),950);
  const market=tool('cometTradePlayer','Trade with vendor','fas fa-coins',()=>openMarket(),951);
  const tokenControls=controls.tokens??controls.token??Object.values(controls).find(c=>['token','tokens'].includes(c?.name));
  if(tokenControls?.tools instanceof Map){tokenControls.tools.set(loot.name,loot);tokenControls.tools.set(market.name,market)}else if(Array.isArray(tokenControls?.tools))tokenControls.tools.push(loot,market);else if(tokenControls?.tools){tokenControls.tools[loot.name]=loot;tokenControls.tools[market.name]=market;}
  if(!isGM)return;
  // Container placeables belong with Foundry's native Tiles and Map Notes.
  const values=Object.values(controls),find=(names)=>values.find(c=>names.includes(c?.name??c?.id));
  const add=(control,entry)=>{if(!control?.tools)return;if(control.tools instanceof Map)control.tools.set(entry.name,entry);else if(Array.isArray(control.tools)){const i=control.tools.findIndex(t=>t.name===entry.name);if(i>=0)control.tools[i]=entry;else control.tools.push(entry);}else control.tools[entry.name]=entry;};
  const tiles=controls.tiles??controls.tile??find(['tiles','tile']),notes=controls.notes??controls.note??find(['notes','note']);
  for(const control of [tiles,notes].filter(Boolean)){
   add(control,tool('comet-designate-container','Create lootable container marker','fas fa-box',designateContainer,950));
   add(control,tool('comet-drop-container','Arm / cancel one Item drop','fas fa-hand-holding',armItemDrop,951));
   add(control,tool('comet-manage-container','Manage container stock and access','fas fa-box-open',manageContainers,952));
  }
  add(tokenControls,tool('comet-mark-defeated','Mark dead / unconscious','fas fa-skull',()=>markDefeated(),952));
}
export function registerLootMarket(){
 Hooks.on('dropCanvasData',(cv,data)=>{
  if(!armedDrop||!game.user?.isGM||data?.type!=='Item')return;
  const armed=armedDrop;armedDrop=null;
  if(armed.sceneId!==scene()?.id||armed.userId!==game.user.id)return;
  void safe(async()=>{
   const i=await fromUuid(data.uuid).catch(()=>null);if(i?.documentName!=='Item'||!Number.isFinite(data.x)||!Number.isFinite(data.y))throw Error('Drop a valid Item at a known scene position.');
   const from=i.parent?.documentName==='Actor'?i.parent:null;
   if(!transferable(i,from))throw Error('Choose actual physical gear without active dependencies, not a reference, service, linked or loaded item.');
   const v=await readForm('Drop item on scene','<form><label>Container name<input name="name" value="'+e(i.name)+'"></label><label>Quantity<input type="number" name="qty" min="1" step="1" value="1"></label><label><input type="checkbox" name="confirm"> Confirm '+(from?'move from '+e(from.name):'declare new loot from this Item template')+'</label></form>',['name','qty','confirm']);if(!v?.confirm||!whole(Number(v.qty))||Number(v.qty)<=0||from&&Number(v.qty)>amountOf(i))return;
   if(scene()?.id!==armed.sceneId)throw Error('The active scene changed; arm the Item drop again.');
   const c=await createContainer({name:v.name,x:data.x,y:data.y,sourceRef:i.uuid});
   if(from)await executeTransfer({source:from,destination:c.actor,itemId:i.id,qty:Number(v.qty),requestId:foundry.utils.randomID(),reason:'WM dropped actual scene inventory'});
   else{const raw=i.toObject();delete raw._id;raw.system={...raw.system,quantity:Number(v.qty),equipped:false,installed:false};await c.actor.createEmbeddedDocuments('Item',[raw]);}
   c.actor.sheet.render({force:true});await publishSource(c.note);
  })();
  return false; // do not also allow a normal drop to create a duplicate
 });
 Hooks.on('canvasReady',()=>{armedDrop=null;});
 Hooks.on('canvasTearDown',()=>{armedDrop=null;});
 Hooks.on('getSceneControlButtons',controls=>populateContainerSceneControls(controls));
 // Native map-pin journal and Token HUD display actual action buttons. Player token-controls fallback does not require HUD ownership.
 const bindJournal=(app,html)=>{
  const doc=app.document??app.object??app.page,j=doc?.documentName==='JournalEntryPage'?doc.parent:doc;
  const link=flags(j,'cometContainerJournal'),el=root(html);
  if(!link?.noteUuid||!el||el.querySelector('.comet-loot-journal'))return;
  const b=document.createElement('button');b.type='button';b.className='comet-loot-journal';b.textContent='Loot';b.addEventListener('click',safe(async()=>{const d=await fromUuid(link.noteUuid);return openLoot(d)}));
  (el.querySelector('.window-content')??el).prepend(b);
 };
 Hooks.on('renderJournalEntrySheet',bindJournal);Hooks.on('renderJournalEntryPageSheet',bindJournal);Hooks.on('renderApplicationV2',bindJournal);
 Hooks.on('renderTokenHUD',(app,html)=>{
  const d=app.object?.document??app.token?.document,el=root(html);
  if(!d||!el||el.querySelector('.comet-hud-loot'))return;
  const market=sourceEligible(d,true),loot=sourceEligible(d);if(!market&&!loot)return;
  const b=document.createElement('button');b.type='button';b.className='control-icon comet-hud-loot';b.title=market?'Trade':'Loot';b.textContent=market?'Trade':'Loot';b.addEventListener('click',safe(()=>market?openMarket(d):openLoot(d)));(el.querySelector('.col.right')??el).append(b);
 });
}

async function editContainerPolicy(d,a){
 requireWM();const p=storagePolicy(a),users=collection(game.users).filter(u=>!u.isGM),keys=users.map((u,i)=>'u'+i);
 const v=await readForm('Container capacity and access','<form><p>Actual stored weight: '+storageWeight(a).toFixed(2)+' lb. A blank capacity leaves the value unspecified; no assumed capacity is imposed. Restricted inventory is published only to permitted user accounts. The scene marker itself remains visible as configured in Foundry.</p><label>Capacity (lb)<input name="capacity" type="number" min="0" step="any" value="'+e(p.capacity??'')+'"></label><label>Source / WM confirmation<input name="source" value="'+e(p.source??'')+'"></label><label>Access'+select('mode',[['public','Public when published'],['restricted','Selected users only'],['private','WM only']].sort((x,y)=>(y[0]===p.mode)-(x[0]===p.mode)))+'</label><label><input name="locked" type="checkbox" '+(p.locked?'checked':'')+'> Locked (no player transfers)</label><fieldset><legend>Permitted accounts for restricted access</legend>'+users.map((u,i)=>'<label><input type="checkbox" name="u'+i+'" '+(p.users.includes(u.id)?'checked':'')+'> '+e(u.name)+'</label>').join('')+'</fieldset><label>Private lock/access notes<textarea name="note">'+e(p.note??'')+'</textarea></label></form>',['capacity','source','mode','locked','note',...keys]);
 if(!v)return;
 const next=validateStoragePolicy({...v,archived:p.archived,users:users.filter((u,i)=>v['u'+i]).map(u=>u.id)});
 if(next.capacity!==null&&storageWeight(a)>next.capacity+1e-7)throw Error('Current stock exceeds proposed capacity. Move inventory before reducing the limit.');
 // Close and revoke first; stale player requests cannot spend stock after a policy change.
 await setBoard(d,closedBoard());await a.setFlag('crichtonis','cometStoragePolicy',next);await d.setFlag('crichtonis','cometContainerLocked',next.locked||next.archived);await setBoard(d,closedBoard());
 ui.notifications.info('Access and capacity saved. Republish the approved inventory after unlocking.');
}
async function containerBulk(d,a,withdraw){
 requireWM();const actors=eligibleWorldInventories(a),v=await readForm(withdraw?'Withdraw from container':'Deposit into container','<form><p>Move actual items and named currency, without creating copies. The published offer is withdrawn before the transfer.</p><label>Other inventory'+select('actor',actors.map(x=>[x.id,x.name]))+'</label></form>',['actor']);if(!v)return;
 const other=actors.find(x=>x.id===v.actor);if(!other)return;
 await setBoard(d,closedBoard());
 return bulkTransferDialog(withdraw?a:other,withdraw?other:a,{reasonPrefix:'WM container '+(withdraw?'withdrawal':'deposit')});
}
async function moveContainer(d,a){
 requireWM();const v=await readForm('Rename or relocate marker','<form><p>Move the marker within this scene without moving or duplicating its backing stock.</p><label>Label<input name="name" value="'+e(flags(d,'cometContainer')?.label??a.name)+'"></label><label>X<input name="x" type="number" value="'+d.x+'"></label><label>Y<input name="y" type="number" value="'+d.y+'"></label><label>Elevation<input name="z" type="number" value="'+Number(d.elevation??0)+'"></label></form>',['name','x','y','z']);
 if(!v?.name.trim()||[v.x,v.y,v.z].some(x=>x===''||!Number.isFinite(Number(x))))return;
 const x=Number(v.x),y=Number(v.y),rect=d.parent?.dimensions?.sceneRect;
 if(rect&&(x<rect.x||y<rect.y||x>rect.x+rect.width||y>rect.y+rect.height))throw Error('Position outside scene bounds.');
 await setBoard(d,closedBoard());await d.update({x,y,elevation:Number(v.z),text:'Loot — '+v.name.trim(),'flags.crichtonis.cometContainer.label':v.name.trim()});
 await a.update({name:'Container — '+v.name.trim()});const j=game.journal.get(d.entryId);if(j&&flags(j,'cometContainerJournal')?.noteUuid===d.uuid)await j.update({name:'Loot — '+v.name.trim()});
}
async function archiveContainer(d,a){
 requireWM();const p=storagePolicy(a);
 if(!p.archived&&(collection(a.items).length||CURRENCIES.some(k=>balance(a,k)>0)))throw Error('Archive only an empty physical inventory. Move or inspect all remaining items and currency first.');
 if(!await confirmCricDialog({title:p.archived?'Restore container':'Archive empty container',content:'<p>Retain the backing document, marker and all transaction receipts. No documents are deleted.</p>'}))return;
 await setBoard(d,closedBoard());await a.setFlag('crichtonis','cometStoragePolicy',{...p,archived:!p.archived,locked:true});await d.setFlag('crichtonis','cometContainerLocked',true);await setBoard(d,closedBoard());
}
