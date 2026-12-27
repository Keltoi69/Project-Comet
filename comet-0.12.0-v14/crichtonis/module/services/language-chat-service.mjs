import { CricDialogV2 } from '../utils/dialog-v14.mjs';
import { CrichtonisApprovalService, canUseCrichtonisApprovalWorkflow } from './approval-service.mjs';

const BaseSettingsApplication = foundry.applications.api.ApplicationV2;
const MODULE_ID = 'crichtonis';

export const DEFAULT_LANGUAGE_REGISTRY = {
  "Trade Talk": { label: "Trade Talk", font: "Arial, sans-serif", cipher: "trade", spoken: true, written: true, sourceStatus: "canon", region: "Survivalists / trade routes", notes: "Degraded trade language used for trade and documentation." },
  "Kings": { label: "Kings", font: "Georgia, serif", cipher: "old-world", spoken: true, written: true, sourceStatus: "canon", region: "Prime Ones / old Laurience Ascendancy", notes: "Language of the Laurience Ascendancy." },
  "Ancient Kings": { label: "Ancient Kings", font: "Times New Roman, serif", cipher: "old-world", spoken: true, written: true, sourceStatus: "canon-derived", region: "Ancient Laurience records", notes: "Formal old-world Kings dialect for ruins, records, and machine archives." },
  "Modern Kings": { label: "Modern Kings", font: "Arial, sans-serif", cipher: "old-world", spoken: true, written: true, sourceStatus: "canon-derived", region: "Prime enclaves / Degenerate communities", notes: "Modernized Kings dialect." },
  "Mystongue": { label: "Mystongue", font: "Palatino Linotype, Palatino, serif", cipher: "arcane", spoken: true, written: true, sourceStatus: "canon", region: "The Lost", notes: "Poetic, metaphor-heavy language of Oath Sworn/Lectonian tradition." },
  "Crystallin": { label: "Crystallin", font: "Trebuchet MS, sans-serif", cipher: "glyphs", spoken: true, written: true, sourceStatus: "canon", region: "Toilers / The Lost", notes: "Gesture, glyph, and limited psychic-intent language." },
  "Buzz": { label: "Buzz", font: "Courier New, monospace", cipher: "clicks", spoken: true, written: false, sourceStatus: "canon", region: "Insectoid hives", notes: "Clicks, gestures, and scents used between hives." },
  "Squamch": { label: "Squamch", font: "Verdana, sans-serif", cipher: "scent", spoken: true, written: false, sourceStatus: "canon", region: "Squamch groves / Wild Ones", notes: "Scent-language understood most fully by Squamch." },
  "Broken Trade Talk": { label: "Broken Trade Talk", font: "Tahoma, sans-serif", cipher: "broken", spoken: true, written: false, sourceStatus: "canon-derived", region: "Insectoid outcasts", notes: "Fragmentary trade pidgin, especially for One of a Kind insectoids." },
  "Local Language": { label: "Local Language", font: "Lucida Sans Unicode, sans-serif", cipher: "local", spoken: true, written: true, sourceStatus: "canon-wm", region: "Settlement-specific", notes: "Template for WM-created settlement languages such as Deepski Local Language." }
};

const FONT_OPTIONS = ["Arial, sans-serif","Georgia, serif","Times New Roman, serif","Palatino Linotype, Palatino, serif","Trebuchet MS, sans-serif","Courier New, monospace","Verdana, sans-serif","Tahoma, sans-serif","Lucida Sans Unicode, sans-serif","Impact, fantasy","Signika, sans-serif"];
const CIPHERS = { trade:['ka','ren','tok','sha','bar','vek','lo','mi'], 'old-world':['laur','ion','prex','zen','dom','sig','cor','val'], arcane:['ae','thyr','om','iel','sha','vael','or','um'], glyphs:['□','△','◇','⬡','⌁','◌','▱','◈'], clicks:['tk','kt','zz','ch','xk','rr','kk','ts'], scent:['bloom','sap','moss','loam','spore','fruit','thorn','root'], broken:['brk','talk','no','yesh','go','find','safe','trade'], local:['ka','de','ski','mur','hal','fen','tor','lan'] };

function safeHtml(value=''){return foundry.utils.escapeHTML(String(value??''));}
function normalizeName(value=''){return String(value??'').trim().toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();}
function languageRoot(value=''){const n=normalizeName(value); if(!n)return''; if(['kings','ancient kings','modern kings'].includes(n))return'kings'; if(['trade talk','broken trade talk'].includes(n))return n; if(n.endsWith(' local language'))return'local language'; return n;}
function rootElement(html){return html?.querySelector?html:(html?.[0]??null);} 
function registryEntries(registry={}){return Object.entries(registry||{}).map(([key,value])=>({key,...(value||{}),label:value?.label||key}));}
function selectedLanguage(){return game.settings?.get?.(MODULE_ID,'languageChatSelected')||game.settings?.get?.(MODULE_ID,'languageChatDefault')||'Trade Talk';}
function setSelectedLanguage(value){return game.settings?.set?.(MODULE_ID,'languageChatSelected',String(value||'Trade Talk'));}
function speakerActorFromChatData(chatData={}){const speaker=chatData?.speaker??ChatMessage?.getSpeaker?.()??{}; if(speaker?.actor)return game.actors?.get?.(speaker.actor)??null; return canvas?.tokens?.controlled?.[0]?.actor??game.user?.character??null;}
function candidateActors(user=game.user){const actors=[]; if(user?.character)actors.push(user.character); if(user?.id===game.user?.id) for(const token of canvas?.tokens?.controlled??[]) if(token?.actor)actors.push(token.actor); return Array.from(new Set(actors.filter(Boolean)));}
function actorLanguageNames(actor){const names=[]; try{for(const item of actor?.items??[]){ if(item?.type==='language'){names.push(item.name); if(item.system?.languageRoot)names.push(item.system.languageRoot); if(item.system?.root)names.push(item.system.root);}}}catch(_){} const sys=actor?.system??{}; for(const entry of Array.isArray(sys.languages)?sys.languages:[]){ if(typeof entry==='string')names.push(entry); else if(entry?.name)names.push(entry.name);} for(const entry of Array.isArray(sys.communication?.knownLanguages)?sys.communication.knownLanguages:[]){ if(typeof entry==='string')names.push(entry); else if(entry?.name)names.push(entry.name);} if(typeof sys.communication?.knownLanguages==='string') names.push(...sys.communication.knownLanguages.split(/[,;|]+/)); return names.map(String).map(s=>s.trim()).filter(Boolean);}
function actorKnowsLanguage(actor, language){const wanted=normalizeName(language); const wantedRoot=languageRoot(language); if(!wanted)return false; for(const name of actorLanguageNames(actor)){const n=normalizeName(name); if(n===wanted)return true; const root=languageRoot(n); if(root && root===wantedRoot && wantedRoot!=='local language')return true;} return false;}
function cipherText(text,cipher='trade'){const bank=CIPHERS[cipher]??CIPHERS.trade; let i=0; return String(text??'').replace(/[A-Za-z0-9']+/g,word=>{const token=bank[i++%bank.length]; if(/^[0-9]+$/.test(word))return word.replace(/[0-9]/g,'?'); return word[0]===word[0]?.toUpperCase()?token.charAt(0).toUpperCase()+token.slice(1):token;});}
function activeApproverIds(){return game.users?.filter?.(u=>u.active&&canUseCrichtonisApprovalWorkflow(u)).map(u=>u.id)??[];}
function usersUnderstanding(language){const ids=new Set(activeApproverIds()); for(const user of game.users??[]){ if(!user.active)continue; if(canUseCrichtonisApprovalWorkflow(user)){ids.add(user.id); continue;} for(const actor of candidateActors(user)) if(actorKnowsLanguage(actor, language)) ids.add(user.id); } return Array.from(ids);}
function messageContentElement(root){return root?.querySelector?.('.message-content')??root?.querySelector?.('[data-message-content]')??root;}
function applyTranslationToContent(content, language, translatedText){ const lang = CrichtonisLanguageChatService.getLanguage(language); const ciphered = cipherText(content, lang.cipher); return `<div class="cric-language-message cric-language-cipher" data-cric-language="${safeHtml(language)}" style="font-family:${safeHtml(lang.font)}"><div class="cric-language-label">${safeHtml(lang.label||language)}</div><div class="cric-language-cipher-text">${safeHtml(ciphered)}</div></div>`; }

export class CrichtonisLanguageSettingsApp extends BaseSettingsApplication {
  static DEFAULT_OPTIONS={id:'crichtonis-language-settings',window:{title:'Crichtonis Language Fonts / Ciphers'}};
  async render(){await CrichtonisLanguageChatService.openSettingsDialog();return this;}
}

export class CrichtonisLanguageChatService {
  static DEFAULT_LANGUAGE_REGISTRY = DEFAULT_LANGUAGE_REGISTRY;
  static FONT_OPTIONS = FONT_OPTIONS;
  static _registered = false;

  static registerSettings(){
    game.settings.register(MODULE_ID,'languageChatEnabled',{name:'Enable Crichtonis Language Chat',hint:'Adds language selection to chat and renders unknown languages with configured fonts/ciphers.',scope:'world',config:true,type:Boolean,default:true});
    game.settings.register(MODULE_ID,'languageChatDefault',{name:'Default Chat Language',hint:'Fallback language for new chat messages.',scope:'world',config:true,type:String,default:'Trade Talk'});
    game.settings.register(MODULE_ID,'languageChatAllowPlayers',{name:'Players May Choose Known Languages',hint:'When enabled, player clients can choose languages known by their active speaker actor.',scope:'world',config:true,type:Boolean,default:true});
    game.settings.register(MODULE_ID,'languageRegistry',{name:'Crichtonis Language Registry',hint:'GM-owned world language/font/cipher registry. Assistant GMs submit changes through CrichtonisApprovalService.',scope:'world',config:false,type:Object,default:DEFAULT_LANGUAGE_REGISTRY});
    game.settings.register(MODULE_ID,'languageChatSelected',{name:'Selected Crichtonis Chat Language',scope:'client',config:false,type:String,default:'Trade Talk'});
    game.settings.registerMenu(MODULE_ID,'languageRegistryMenu',{name:'Configure Crichtonis Languages',label:'Language Fonts / Ciphers',hint:'GM/Assistant GM controls for language names, fonts, ciphers, and notes.',icon:'fas fa-language',type:CrichtonisLanguageSettingsApp,restricted:false});
  }

  static register(){ if(this._registered)return; this._registered=true; Hooks.on('chatMessage',(chatLog,message,chatData)=>this.onChatMessage(chatLog,message,chatData)); Hooks.on('renderChatMessageHTML',(message,html)=>this.renderMessage(message,html)); Hooks.on('renderChatLog',(app,html)=>this.renderChatControls(html)); Hooks.on('renderApplicationV2',(app,element)=>this.maybeRenderChatControls(app,element)); }
  static registry(){const reg=game.settings?.get?.(MODULE_ID,'languageRegistry')||{}; return foundry.utils.mergeObject(foundry.utils.deepClone(DEFAULT_LANGUAGE_REGISTRY),reg,{inplace:false,insertKeys:true,overwrite:true});}
  static getLanguage(language){const registry=this.registry(); return registry[language]||registry[Object.keys(registry).find(k=>normalizeName(k)===normalizeName(language))]||registry['Trade Talk'];}
  static options(){return registryEntries(this.registry()).sort((a,b)=>a.label.localeCompare(b.label));}
  static actorKnowsLanguage(actor, language){return actorKnowsLanguage(actor, language);}
  static optionsForActor(actor=null,{includeAll=false}={}){const opts=this.options(); if(includeAll||canUseCrichtonisApprovalWorkflow(game.user))return opts; if(!actor)return opts.filter(o=>normalizeName(o.key)==='trade talk'); const known=opts.filter(o=>actorKnowsLanguage(actor,o.key)); return known.length?known:opts.filter(o=>normalizeName(o.key)==='trade talk');}

  static onChatMessage(chatLog,message,chatData){
    if(!game.settings?.get?.(MODULE_ID,'languageChatEnabled')) return true;
    const language=selectedLanguage();
    const lang=this.getLanguage(language);
    const actor=speakerActorFromChatData(chatData);
    const allowPlayers=game.settings?.get?.(MODULE_ID,'languageChatAllowPlayers')!==false;
    if(!canUseCrichtonisApprovalWorkflow(game.user)){
      if(!allowPlayers) return true;
      if(!actorKnowsLanguage(actor,language)){
        ui.notifications?.warn?.(`${actor?.name||'Your speaker'} does not know ${lang.label||language}.`);
        return false;
      }
    }
    const plain=String(message??'').trim();
    // Native commands and private chat must retain core visibility.
    if(!plain||plain.startsWith('/')||chatData?.whisper?.length||chatData?.blind||chatData?.messageMode&&chatData.messageMode!=='publicroll') return true;
    const publicContent=applyTranslationToContent(plain,language,plain);
    const speaker=chatData?.speaker??ChatMessage.getSpeaker({actor});
    const flags={...(chatData.flags??{}),[MODULE_ID]:{...(chatData.flags?.[MODULE_ID]??{}),languageChat:{language,font:lang.font,cipher:lang.cipher,splitTranslation:true,plainStored:false}}};
    ChatMessage.create({speaker,content:publicContent,style:chatData.style,flags});
    const recipients=usersUnderstanding(language);
    const translation=`<div class="cric-language-translation-card"><h3>${safeHtml(lang.label||language)} Translation</h3><p>${safeHtml(plain)}</p><p class="hint">Recipients understand this language or have GM/Assistant GM access.</p></div>`;
    if(recipients.length) ChatMessage.create({speaker,whisper:recipients,content:translation,flags:{[MODULE_ID]:{languageChatTranslation:{language,sourceSpeaker:speaker?.alias||actor?.name||'',gmTranslationCard:true}}}});
    return false;
  }

  static renderMessage(message,html){
    const root=rootElement(html); if(!root)return; const data=message.getFlag?.(MODULE_ID,'languageChat'); if(!data?.language)return; const lang=this.getLanguage(data.language); const label=root.querySelector?.('.cric-language-label'); if(label)label.textContent=lang.label||data.language; const block=root.querySelector?.('.cric-language-message'); if(block){block.style.fontFamily=lang.font||data.font||'serif'; block.dataset.cricLanguage=data.language;} const content=messageContentElement(root); if(content&&!root.querySelector?.('.cric-language-cipher-text')) content.style.fontFamily=lang.font||data.font||'serif';
  }
  static maybeRenderChatControls(app,element){const id=app?.id||app?.constructor?.name||''; if(/chat/i.test(id)) this.renderChatControls(element);}
  static renderChatControls(html){
    const root=rootElement(html); if(!root||root.querySelector('.cric-language-chat-control'))return; const form=root.querySelector('#chat-form')||root.querySelector('form'); if(!form)return; const actor=speakerActorFromChatData({}); const opts=this.optionsForActor(actor); const selected=selectedLanguage(); const options=opts.map(o=>`<option value="${safeHtml(o.key)}" ${o.key===selected?'selected':''}>${safeHtml(o.label||o.key)}</option>`).join(''); const control=document.createElement('div'); control.className='cric-language-chat-control'; control.innerHTML=`<label>Language</label><select class="cric-chat-language-select">${options}</select>${canUseCrichtonisApprovalWorkflow(game.user)?'<button type="button" class="cric-configure-languages"><i class="fas fa-language"></i></button>':''}`; form.prepend(control); control.querySelector('select')?.addEventListener('change',ev=>setSelectedLanguage(ev.currentTarget.value)); control.querySelector('.cric-configure-languages')?.addEventListener('click',ev=>{ev.preventDefault(); this.openSettingsDialog();});
  }

  static async openSettingsDialog(){
    if(!canUseCrichtonisApprovalWorkflow(game.user)){ui.notifications?.warn?.('Only GM/Assistant GM users can configure Crichtonis languages.');return null;}
    const registry=this.registry(); const rows=registryEntries(registry).map((entry,i)=>`<tr><td><input name="key-${i}" value="${safeHtml(entry.key)}"></td><td><input name="label-${i}" value="${safeHtml(entry.label)}"></td><td><select name="font-${i}">${FONT_OPTIONS.map(f=>`<option value="${safeHtml(f)}" ${f===(entry.font||'')?'selected':''}>${safeHtml(f)}</option>`).join('')}</select></td><td><input name="cipher-${i}" value="${safeHtml(entry.cipher||'trade')}"></td><td><input type="checkbox" name="spoken-${i}" ${entry.spoken!==false?'checked':''}></td><td><input type="checkbox" name="written-${i}" ${entry.written?'checked':''}></td><td><input name="status-${i}" value="${safeHtml(entry.sourceStatus||'canon')}"></td><td><input name="region-${i}" value="${safeHtml(entry.region||'')}"></td></tr>`).join('');
    const content=`<form class="cric-language-settings cric-scroll-body"><table><thead><tr><th>Name</th><th>Label</th><th>Font</th><th>Cipher</th><th>Spoken</th><th>Written</th><th>Status</th><th>Region</th></tr></thead><tbody>${rows}</tbody></table><p class="hint">Assistant GMs submit changes to active GMs; full GMs apply immediately.</p></form>`;
    const data=await CricDialogV2.wait({window:{title:'Configure Crichtonis Languages'},content,buttons:[{action:'save',label:game.user?.isGM?'Save':'Submit to GM',default:true,callback:(_event,button)=>{const form=button.form;const data={}; let i=0; while(form.querySelector(`[name="key-${i}"]`)){ const key=form.querySelector(`[name="key-${i}"]`)?.value?.trim(); if(key)data[key]={label:form.querySelector(`[name="label-${i}"]`)?.value?.trim()||key,font:form.querySelector(`[name="font-${i}"]`)?.value||'Arial, sans-serif',cipher:form.querySelector(`[name="cipher-${i}"]`)?.value?.trim()||'trade',spoken:!!form.querySelector(`[name="spoken-${i}"]`)?.checked,written:!!form.querySelector(`[name="written-${i}"]`)?.checked,sourceStatus:form.querySelector(`[name="status-${i}"]`)?.value?.trim()||'canon',region:form.querySelector(`[name="region-${i}"]`)?.value?.trim()||'',notes:registry[key]?.notes||''}; i++; } return data;}},{action:'cancel',label:'Cancel'}],rejectClose:false});
    if(!data||typeof data!=='object')return null;
    if(game.user?.isGM){ await game.settings.set(MODULE_ID,'languageRegistry',data); ui.notifications?.info?.('Crichtonis language registry updated.'); return data; }
    return CrichtonisApprovalService.submitWorldSettingsRequest('languageRegistry',data,{label:'Crichtonis Language Registry Change'});
  }
}
