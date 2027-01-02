import {setDocumentOwnership as setOwnership,serialFor} from './comet-integrity.mjs';
// D126a/D127/D141–145: actual shared stock, not a second resource total.
import {CometCampaignService} from './comet-campaign-service.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
import {requireWM,executeTransfer,whole} from './comet-inventory-transactions.mjs';
import {actualRows,bulkTransferDialog,eligibleWorldInventories,storageSummary} from './comet-storage-operations.mjs';
import {storagePolicy,validateStoragePolicy} from './comet-storage-policy.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??'')), c=x=>Array.from(x??[]), flag=(d,k)=>d?.getFlag?.('crichtonis',k), id=()=>foundry.utils.randomID();
const sel=(key,rows)=>'<select name="'+key+'">'+rows.map(([v,n])=>'<option value="'+e(v)+'">'+e(n)+'</option>').join('')+'</select>';
const parties='cometParties',publicKey='cometPartyView';
const records=j=>flag(j,parties)??{};
const partyActor=p=>{const a=game.actors.get(p.actorId);if(!a||flag(a,'cometPartyBacking')?.partyId!==p.id)throw Error('Party storage missing or does not match its record.');return a;};
const members=p=>p.members.map(x=>game.actors.get(x)).filter(a=>a?.type==='character');
export function partyMember(p,actor,user){return !!actor&&p.members.includes(actor.id)&&actor.type==='character'&&(user?.isGM||!!user&&actor.testUserPermission?.(user,'OWNER'));}
export function partyOwnership(p,actors,users){return {default:0,...Object.fromEntries(users.filter(u=>!u.isGM&&actors.some(a=>partyMember(p,a,u))).map(u=>[u.id,2]))};}
const publicationKey=j=>'comet:party-publication:'+j.uuid;
async function save(j,p){await serialFor(publicationKey(j),()=>saveUnlocked(j,p));}
async function saveUnlocked(j,p){await j.setFlag('crichtonis',parties,{...records(j),[p.id]:p});}
export function partySnapshot(p,a,roster,revision){
 return {id:p.id,name:p.name,members:roster.map(x=>({id:x.id,name:x.name})),entries:actualRows(a).map(x=>({kind:x.kind,id:x.id,name:x.name,qty:x.qty,quality:x.quality??'',hp:x.hp??null})),storage:storageSummary(a),notes:p.playerNotes??'',travel:p.travel??'',revision};
}
export async function publishParty(j,p){
 requireWM();return serialFor(publicationKey(j),()=>publishLatest(j,p.id));
}
async function revokeKnownPartyViews(partyId){
 for(const view of c(game.journal).filter(v=>flag(v,publicKey)?.id===partyId))await setOwnership(view,{default:0});
}
async function publishLatest(j,partyId){
 requireWM();const p=records(j)[partyId];
 if(!p){await revokeKnownPartyViews(partyId);throw Error('Party backing not associated with a valid party.');}
 if(p.state!=='ready'){const view=p.viewId&&game.journal.get(p.viewId);if(view&&flag(view,publicKey)?.id===p.id)await setOwnership(view,{default:0});throw Error('Party record is not ready; publication withheld.');}
 let a;try{a=partyActor(p);}catch(err){await revokeKnownPartyViews(partyId);throw err;}if(storagePolicy(a).archived){const view=p.viewId&&game.journal.get(p.viewId);if(view&&flag(view,publicKey)?.id===p.id)await setOwnership(view,{default:0});throw Error('Party storage is archived; publication withheld.');}
 const roster=members(p),ownership=partyOwnership(p,roster,c(game.users));
 let view=p.viewId?game.journal.get(p.viewId):null;
 if(view&&flag(view,publicKey)?.id!==p.id)throw Error('Party view identity mismatch.');
 const snapshot=partySnapshot(p,a,roster,id());
 const content='<p>Shared inventory is a WM-managed actual store. Use Party Management on your character sheet to request a contribution or withdrawal.</p><p>'+e(snapshot.notes)+'</p><p>'+e(snapshot.travel)+'</p><table><thead><tr><th>Inventory</th><th>Quantity</th><th>Quality</th></tr></thead><tbody>'+snapshot.entries.map(r=>'<tr><td>'+e(r.name)+'</td><td>'+r.qty+'</td><td>'+e(r.quality)+'</td></tr>').join('')+'</tbody></table>';
 if(!view){view=await JournalEntry.create({name:p.name+' — Party inventory',ownership:{default:0},flags:{crichtonis:{[publicKey]:snapshot}},pages:[{name:'Party inventory',type:'text',text:{format:1,content}}]});if(!view)throw Error('Party view creation failed.');await saveUnlocked(j,{...p,viewId:view.id});}
 // Revoke prior access before publishing updated stock or membership.
 await setOwnership(view,{default:0});await view.setFlag('crichtonis',publicKey,snapshot);const page=c(view.pages)[0];if(page)await page.update({'text.content':content});await view.update({name:p.name+' — Party inventory'});await setOwnership(view,ownership);return view;
}
async function createParty(j){
 const v=await readForm('Create party','<form><label>Party name<input name="name"></label><label>Shared storage capacity (lb; blank = not specified)<input type="number" min="0" step="any" name="capacity"></label><label>Capacity source / note<input name="source"></label></form>',['name','capacity','source']);
 if(!v?.name.trim())return;
 const p={id:id(),name:v.name.trim(),members:[],playerNotes:'',travel:'',wmNotes:'',history:[],state:'prepared',created:Date.now()};
 const policy=validateStoragePolicy({capacity:v.capacity,source:v.source,mode:'private',users:[]});
 await save(j,p);
 const a=await Actor.create({name:'Party storage — '+p.name,type:'npc',ownership:{default:0},flags:{crichtonis:{cometPartyBacking:{partyId:p.id},cometStoragePolicy:policy,cometKeepLinked:true}}});
 if(!a)throw Error('Party storage creation failed; review prepared record.');p.actorId=a.id;p.state='ready';await save(j,p);await publishParty(j,p);return records(j)[p.id];
}
async function editParty(j,p){
 const chars=c(game.actors).filter(a=>a.type==='character'),keys=chars.map((a,i)=>'m'+i),s=storagePolicy(partyActor(p));
 const v=await readForm('Party roster — '+p.name,'<form><label>Name<input name="name" value="'+e(p.name)+'"></label><div style="max-height:35vh;overflow:auto">'+chars.map((a,i)=>'<label><input type="checkbox" name="m'+i+'" '+(p.members.includes(a.id)?'checked':'')+'> '+e(a.name)+'</label>').join('')+'</div><label>Capacity lb (blank = unspecified)<input name="capacity" value="'+e(s.capacity??'')+'"></label><label>Capacity source / note<input name="source" value="'+e(s.source??'')+'"></label><label>Shared notes / objectives<textarea name="notes">'+e(p.playerNotes)+'</textarea></label><label>Shared travel record (notes only)<textarea name="travel">'+e(p.travel)+'</textarea></label><label>Private WM notes<textarea name="private">'+e(p.wmNotes)+'</textarea></label></form>',['name','capacity','source','notes','travel','private',...keys]);
 if(!v?.name.trim())return;
 const policy=validateStoragePolicy({capacity:v.capacity,source:v.source,mode:'private',users:[]});
 const a=partyActor(p),weight=storageSummary(a).weight;if(policy.capacity!==null&&weight>policy.capacity)throw Error('New capacity is smaller than actual stored weight. Move stock first.');
 const next={...p,name:v.name.trim(),members:chars.filter((x,i)=>v['m'+i]).map(x=>x.id),playerNotes:v.notes,travel:v.travel,wmNotes:v.private,history:[...(p.history??[]),{kind:'roster/notes',by:game.user.id,at:Date.now(),before:p.members}]};
 await serialFor(publicationKey(j),async()=>{const current=records(j)[p.id];if(!current||current.state!=='ready'||current.actorId!==next.actorId)throw Error('Party changed; reopen management.');const view=current.viewId&&game.journal.get(current.viewId);if(view&&flag(view,publicKey)?.id===p.id)await setOwnership(view,{default:0});await a.update({'flags.crichtonis.cometStoragePolicy':policy},{cometStorageExplicit:true});await a.update({name:'Party storage — '+next.name});await saveUnlocked(j,{...next,viewId:current.viewId});await publishLatest(j,p.id);});
}
async function partyTransfer(j,p,withdraw){
 const a=partyActor(p),others=eligibleWorldInventories(a).filter(x=>!flag(x,'cometPartyBacking')||x.id!==a.id);
 const v=await readForm(withdraw?'Party withdrawal / expenditure':'Party contribution','<form><p>Actual stock moves between documents, including named currency. Expenditure requires a real recipient, e.g. a merchant or WM-designated storage actor. No automatic award or exchange rate.</p><label>'+ (withdraw?'Recipient':'Source')+sel('actor',others.map(x=>[x.id,x.name]))+'</label></form>',['actor']);if(!v)return;
 const other=others.find(x=>x.id===v.actor);if(!other)return;
 return bulkTransferDialog(withdraw?a:other,withdraw?other:a,{reasonPrefix:withdraw?'Party withdrawal / expense':'Party contribution'});
}
async function partyHistory(j,p){
 const a=partyActor(p),rows=Object.values(flag(j,'cometInventoryReceipts')??{}).filter(r=>r.source===a.uuid||r.destination===a.uuid).sort((a,b)=>b.at-a.at);
 return readForm('Party records — '+p.name,'<form><p>Actual acquisition, contribution and expense receipts (latest first).</p><ul>'+rows.map(r=>'<li>'+e(r.state)+' · '+e(r.itemName)+' × '+r.quantity+' · '+e(r.source===a.uuid?'Outgoing':'Incoming')+' · '+e(r.reason)+' · '+e(r.id)+'</li>').join('')+'</ul></form>',[],'Close');
}
export async function openPartyManagement(){
 requireWM();const j=await CometCampaignService.campaignJournal();
 const v=await readForm('Party management','<form><label>Party'+sel('party',[['new','Create party'],...Object.values(records(j)).map(p=>[p.id,p.name+' ('+p.state+')'])])+'</label><label>Operation'+sel('op',[['overview','Open management'],['requests','Review pending requests']])+'</label></form>',['party','op']);
 if(!v)return;if(v.op==='requests')return partyInbox();if(v.party==='new'){const p=await createParty(j);if(p)return editParty(j,p);return;}
 const p=records(j)[v.party];if(!p||p.state!=='ready')throw Error('Party record is not ready; inspect the private campaign journal and storage actor.');
 const a=partyActor(p),s=storageSummary(a);
 const w=await readForm(p.name+' — Party management','<form><p>'+e(members(p).map(x=>x.name).join(', ')||'No members')+'</p><p>Shared weight: '+s.weight.toFixed(2)+' / '+e(s.capacity??'not specified')+' lb.</p><ul>'+actualRows(a).map(r=>'<li>'+e(r.name)+' × '+r.qty+' · '+e(r.quality)+'</li>').join('')+'</ul><label>Operation'+sel('op',[['edit','Edit roster, travel record and notes'],['contribute','Bulk contribution'],['withdraw','Bulk withdrawal / expense'],['inventory','Open private storage sheet'],['publish','Refresh member-only journal'],['history','Acquisition and expense history'],['requests','Review player requests']])+'</label></form>',['op']);
 if(!w)return;if(w.op==='edit')return editParty(j,p);if(w.op==='contribute')return partyTransfer(j,p,false);if(w.op==='withdraw')return partyTransfer(j,p,true);if(w.op==='inventory')return a.sheet.render({force:true});if(w.op==='publish'){const view=await publishParty(j,p);return view.sheet.render({force:true})}if(w.op==='history')return partyHistory(j,p);if(w.op==='requests')return partyInbox();
}
export async function openPlayerParty(actor=null){
 if(!actor){const chars=c(game.actors).filter(a=>a.type==='character'&&(game.user.isGM||a.isOwner));const v=await readForm('Party management','<form><label>Character'+sel('actor',chars.map(a=>[a.id,a.name]))+'</label></form>',['actor']);actor=chars.find(a=>a.id===v?.actor);}
 if(!actor||actor.type!=='character'||!game.user.isGM&&!actor.isOwner)return;
 const views=c(game.journal).filter(j=>flag(j,publicKey)?.members?.some(m=>m.id===actor.id)&&j.testUserPermission(game.user,'OBSERVER'));
 if(!views.length)return ui.notifications.info('No shared party has published a roster for this character.');
 const select=await readForm('Party inventory','<form><label>Party'+sel('party',views.map(j=>[j.id,flag(j,publicKey).name]))+'</label><label>Operation'+sel('op',[['view','View shared journal'],['withdraw','Request withdrawal'],['deposit','Offer contribution']])+'</label></form>',['party','op']);if(!select)return;
 const view=views.find(j=>j.id===select.party),p=flag(view,publicKey);if(!p)return;if(select.op==='view')return view.sheet.render({force:true});
 const rows=select.op==='withdraw'?p.entries:actualRows(actor);if(!rows.length)return ui.notifications.info('No available rows.');
 const v=await readForm('Party transfer request','<form><label>Inventory'+sel('item',rows.map(r=>[r.kind+':'+r.id,r.name+' × '+r.qty]))+'</label><label>Quantity<input type="number" min="1" step="1" name="qty" value="1"></label><label>Purpose / expense<textarea name="note"></textarea></label></form>',['item','qty','note']);if(!v)return;
 const r=rows.find(x=>x.kind+':'+x.id===v.item),qty=Number(v.qty);
 if(!r||!whole(qty)||qty<1||qty>r.qty||!v.note.trim())throw Error('Choose a valid quantity and purpose.');
 return ChatMessage.create({whisper:c(game.users).filter(u=>u.isGM).map(u=>u.id),content:'<p>Party '+e(select.op)+' request — '+e(actor.name)+' · '+e(r.name)+' × '+qty+' · '+e(v.note)+'</p>',flags:{crichtonis:{cometPartyRequest:{party:p.id,actor:actor.id,revision:p.revision,mode:select.op,kind:r.kind,item:r.id,qty,note:v.note}}}});
}
export async function reviewPartyRequest(j,msg){
 requireWM();const req=flag(msg,'cometPartyRequest'),user=game.users.get(msg.author?.id??msg._source?.author),p=records(j)[req?.party],a=game.actors.get(req?.actor);
 if(!p||p.state!=='ready'||!partyMember(p,a,user)||!['withdraw','deposit'].includes(req.mode)||!['item','currency'].includes(req.kind)||!whole(req.qty)||req.qty<1)throw Error('Invalid or no longer authorized party request.');
 const store=partyActor(p),view=game.journal.get(p.viewId),source=req.mode==='withdraw'?store:a,dest=req.mode==='withdraw'?a:store;
 const valid=()=>{const latest=records(j)[p.id];return !!latest&&partyMember(latest,a,user)&&flag(view,publicKey)?.revision===req.revision&&actualRows(source).some(r=>r.kind===req.kind&&r.id===req.item&&r.qty>=req.qty)&&(req.mode!=='withdraw'||flag(view,publicKey)?.entries.some(r=>r.kind===req.kind&&r.id===req.item&&r.qty>=req.qty));};
 if(!valid())throw Error('Party membership, stock or publication changed. Request again.');
 const v=await readForm('Approve party transfer','<form><p>'+e(source.name)+' → '+e(dest.name)+'; '+e(req.qty)+' units. Purpose: '+e(req.note)+'</p><label>WM reason<textarea name="reason"></textarea></label><label><input name="overload" type="checkbox"> Confirm character overload if needed</label><label><input name="confirm" type="checkbox"> Confirm current ownership, actual stock and access</label></form>',['reason','overload','confirm']);
 if(!v?.confirm||!v.reason.trim())return;
 return executeTransfer({source,destination:dest,itemId:req.kind==='item'?req.item:null,currency:req.kind==='currency'?req.item:null,qty:req.qty,requestId:msg.id,reason:'Party '+req.mode+' — '+v.reason,acceptOverload:v.overload,validate:valid});
}
export async function refreshPartyStore(actor){
 requireWM();const k=flag(actor,'cometPartyBacking')?.partyId;if(!k)return;const j=game.journal.find(j=>flag(j,'cometJournalKind')==='wmCampaign');if(!j){await revokeKnownPartyViews(k);throw Error('Party backing not associated with a valid party.');}return serialFor(publicationKey(j),async()=>{const p=records(j)[k];if(!p){await revokeKnownPartyViews(k);throw Error('Party backing not associated with a valid party.');}if(p.actorId!==actor.id)throw Error('Party backing not associated with a valid party.');return publishLatest(j,k);});
}
export async function partyInbox(){
 requireWM();const j=await CometCampaignService.campaignJournal(),dismissed=flag(j,'cometPartyDismissed')??{},receipts=flag(j,'cometInventoryReceipts')??{};
 const msgs=c(game.messages).filter(m=>flag(m,'cometPartyRequest')&&!dismissed[m.id]&&!receipts[m.id]);
 if(!msgs.length)return ui.notifications.info('No pending party requests.');
 const v=await readForm('Party request inbox','<form><label>Request'+sel('msg',msgs.map(m=>[m.id,String(m.content??'').replace(/<[^>]*>/g,' ').slice(0,160)]))+'</label><label>Action'+sel('op',[['review','Review actual request'],['decline','Decline']])+'</label><label>Decline reason<textarea name="reason"></textarea></label></form>',['msg','op','reason']);if(!v)return;
 const m=msgs.find(x=>x.id===v.msg);if(!m)return;
 if(v.op==='decline'&&v.reason.trim())return j.setFlag('crichtonis','cometPartyDismissed',{...dismissed,[m.id]:{reason:v.reason,at:Date.now(),by:game.user.id}});
 if(v.op==='review')return reviewPartyRequest(j,m);
}
export async function refreshPartiesForActor(actor){
 requireWM();const j=game.journal.find(j=>flag(j,'cometJournalKind')==='wmCampaign');if(!j)return;
 for(const p of Object.values(records(j)).filter(p=>p.state==='ready'&&p.members.includes(actor.id)))await publishParty(j,p);
}
