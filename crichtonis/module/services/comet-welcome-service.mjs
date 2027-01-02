import {CricDialogV2} from '../utils/dialog-v14.mjs';
import {WM_GUIDE_PACK,WM_GUIDE_IDS} from '../data/comet-guide-index.mjs';

// This is an editorial milestone, not a comparison of patch numbers. Change the
// milestone and its guide on each significant release, not every hotfix.
export const NOTICE_MILESTONE='0.12.44';
const scope='crichtonis',WELCOME='cometWelcomeDismissed',UPDATE='cometReleaseDismissed';
const WELCOME_GUIDES=['WasteMaster feature guide index','First steps for a WasteMaster','Compendium use and world imports','Character creation and origin review','Coin flips and custom skills','Combat dashboard','Lootable scene containers','Party management','Settlement journals'];
const UPDATE_GUIDES=['Development release 0.12.44','Development release 0.12.40','Development release 0.12.39','Development release 0.12.38','Development release 0.12.37','Development release 0.12.36','Development release 0.12.35','Development release 0.12.34','Development release 0.12.32','Development release 0.12.31','Development release 0.12.30','Development release 0.12.29','Development release 0.12.28','Development release 0.12.18','Development release 0.12.17','Merchant calendar and rest','Creating languages and fonts','Development release 0.12.16','Language and translation','Optional Dice So Nice coins','Mounted adversaries','Building an Adversary','Token light sources','Theme and Coin Appearance','Range and Targeting','WasteMaster feature guide index'];
// Foundry isGM also includes Assistants. Notices are reserved for the full role.
export function canOpenWMNotices(user=globalThis.game?.user){
 return user?.isGM===true && user.role===(globalThis.CONST?.USER_ROLES?.GAMEMASTER??4);
}
export const WM_NOTICE_TOOL_IDS=Object.freeze(['comet-welcome','comet-release-notes','comet-feature-guides']);
const noticeApps=new Set();
export function closeRevokedNoticeApps(){
 if(canOpenWMNotices())return;
 for(const app of noticeApps){app.element?.querySelector?.('.comet-wm-notice')?.replaceChildren();void app.close().catch(error=>console.warn('Crichtonis | closing restricted notice',error));}
}
export function startupNotices({user=null,worldId='',welcomeDismissed=false,releaseDismissed='',milestone=NOTICE_MILESTONE}={}){
 if(!canOpenWMNotices(user)||/^comet-quench(?:-|$)/i.test(String(worldId)))return [];
 return [...(!welcomeDismissed?['welcome']:[]),...(releaseDismissed!==milestone?['release']:[])];
}
export function registerCometNoticeSettings(){
 // User scope persists for the same account in this world, across browsers.
 game.settings.register(scope,WELCOME,{name:'Dismiss WasteMaster welcome',scope:'user',config:false,type:Boolean,default:false});
 game.settings.register(scope,UPDATE,{name:'Dismissed Crichtonis release notice',scope:'user',config:false,type:String,default:''});
 Hooks.on('updateUser',(user,changes)=>{if(user.id===game.user?.id&&Object.hasOwn(changes,'role'))closeRevokedNoticeApps();});
}
export async function openCometGuide(title){
 if(!canOpenWMNotices())return;
 const id=WM_GUIDE_IDS[title];
 if(!id)return ui.notifications.warn('This feature guide is not registered.');
 const pack=game.packs.get(WM_GUIDE_PACK);
 if(!pack)return ui.notifications.warn('The WasteMaster feature guide compendium is missing. Reinstall the system or use the installed compendium list.');
 const doc=await pack.getDocument(id);
 if(!canOpenWMNotices())return;
 if(!doc)return ui.notifications.warn('The requested feature guide is unavailable in this system version.');
 return doc.sheet.render({force:true});
}
function node(tag,text){
 const el=document.createElement(tag);
 if(text!==undefined)el.textContent=text;
 return el;
}
function guideLinks(names){
 const ul=node('ul');ul.classList.add('comet-notice-links');
 for(const title of names){
  const li=node('li'),a=node('a',title);a.href='#';a.dataset.cometGuide=title;
  a.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();void openCometGuide(title).catch(error=>{console.error('Crichtonis | opening guide',error);ui.notifications.error('Unable to open the feature guide. See the installed compendium or console.');});});
  li.append(a);ul.append(li);
 }
 return ul;
}
function makeNoticeContent(kind){
 if(!canOpenWMNotices())return null;
 const content=node('div');content.className='comet-wm-notice';content.dataset.cometNoticeKind=kind;
 if(kind==='welcome'){
  content.append(node('p','Welcome to Crichtonis, WasteMaster. Before the survivors venture into the wastes, take a little time to familiarize yourself with the tools at your disposal. The system handles much of the bookkeeping, but it is still you who determines what the circumstances of an encounter demand.'),
    node('h3','Preparing your world'),node('p','There are no required compendium imports. The installed Crichtonis packs are already available in the Compendium Packs sidebar. Make an individual world copy or drag an Item onto an appropriate sheet when you have need of it. Copying all of the compendiums is unnecessary.'),
    node('p','Begin by creating a character and assigning the intended player ownership. The Origins, Core Equipment, Feats, Skills and Actions packs contain the available source records and examples. Skills are not an exhaustive list; players and WasteMasters may create their own. The Gear Box and adventures are independent supplements.'),
    node('p','The compass tab contains the WasteMaster Tools. Use the scene controls for shared cover and for lootable containers. The feature guides below explain each procedure.'),
    node('h3','Getting started'),guideLinks(WELCOME_GUIDES));
 }else{
  content.append(node('p','Installed system: '+String(game.system?.version??'unknown')+'. The 0.12.44 playtest includes photorealistic actor artwork and a WasteMaster review tool to update exact-source imported actors. It retains the 0.12.42 and 0.12.43 language, theme and interface fixes. Quench remains ungated; use a disposable test world only.'),node('p','The means by which we prepare the wastes for our survivors have changed a little with this iteration. Several of the tools used to create characters and prepare an encounter have been revised; the agreed rules remain the same.'),
    node('ul'));const list=content.lastElementChild;
  for(const text of ['Only a full Game Master can open these notices and their feature guide shortcuts.','Prepare a copy of an adversary template and keep its carried gear distinct from its claws or built-in weapons. The survivors may still devise their own skills.','A survivor can kindle or extinguish a confirmed light from the token controls. Choose the fuel and burn time before use.','Choose a society appearance and a coin finish under system settings. Coins depict settled results.','Riders and mounts use independent records. Language translations appear only for eligible accounts. Optional Dice So Nice coin packs depict settled results.','The merchant calendar tracks the date of Starfall with 25-hour days. Click the date above chat or enable the compact calendar at login; the calendar is standalone and requires no external calendar module. You may add a tongue and its own font from WasteMaster Tools. Use the calendar to confirm upkeep, qualifying rest and timed effects.'])list.append(node('li',text));
  content.append(node('h3','Related feature guides'),guideLinks(UPDATE_GUIDES));
 }
 content.append(node('p','You can reopen this window from WasteMaster Tools whenever you need it.'));
 return content;
}
const inFlight=new Map(),shownThisSession=new Set();
export async function openCometNotice(kind,{automatic=false}={}){
 if(!canOpenWMNotices()||!['welcome','release'].includes(kind))return;
 if(inFlight.has(kind))return inFlight.get(kind);
 if(automatic&&shownThisSession.has(kind))return;
 shownThisSession.add(kind);
 const run=(async()=>{
  // V14 DialogV2 requires an attribute-free root; preserve links/listeners on its child.
  const wrapper=node('div');wrapper.append(makeNoticeContent(kind));
  const result=await CricDialogV2.wait({window:{title:kind==='welcome'?'Welcome to Crichtonis':'Crichtonis — What has changed ('+String(game.system?.version??NOTICE_MILESTONE)+')',resizable:true},position:{width:670},content:wrapper,buttons:[
   {action:'dismiss',label:'Dismiss',default:true},
   {action:'suppress',label:kind==='welcome'?'Do not show again':'Do not show this release again'}
  ],modal:false,rejectClose:false,
  render:(_event,dialog)=>{noticeApps.add(dialog);if(!canOpenWMNotices())closeRevokedNoticeApps();},
  close:(_event,dialog)=>noticeApps.delete(dialog)});
  if(result==='suppress'&&canOpenWMNotices())await game.settings.set(scope,kind==='welcome'?WELCOME:UPDATE,kind==='welcome'?true:NOTICE_MILESTONE);
 })();
 inFlight.set(kind,run);
 try{await run;}finally{inFlight.delete(kind);}
}
export async function showCometStartupNotices(){
 if(!canOpenWMNotices())return;
 const pending=startupNotices({user:game.user,worldId:game.world?.id,welcomeDismissed:game.settings.get(scope,WELCOME),releaseDismissed:game.settings.get(scope,UPDATE)});
 for(const kind of pending)await openCometNotice(kind,{automatic:true});
}
