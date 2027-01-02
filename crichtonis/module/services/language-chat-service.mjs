import {escapeMarkup} from '../utils/comet-safe-markup.mjs';
import {toilerExpressionAllowed} from '../data/v3-occupation-contract.mjs';
import {DEFAULT_LANGUAGE_REGISTRY,FONT_OPTIONS,actorLanguageNames,canonicalName,actorKnowsLanguage,cipherText,normalizeName} from './comet-language-contract.mjs';
export {DEFAULT_LANGUAGE_REGISTRY,actorKnowsLanguage,cipherText} from './comet-language-contract.mjs';
import {activeWM,serialFor} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
import {validLanguageKey,normalizeLanguage,mergeLanguages,customFonts,fontEntry,customKey,fontFamily,customCipher,languageGlyphs} from './comet-custom-language.mjs';
import { CricDialogV2 } from '../utils/dialog-v14.mjs';
import { canUseCrichtonisApprovalWorkflow } from './approval-service.mjs';

const BaseSettingsApplication = foundry.applications.api.ApplicationV2;
const MODULE_ID = 'crichtonis';

function safeHtml(value=''){return foundry.utils.escapeHTML(String(value??''));}
function rootElement(html){return html?.querySelector?html:(html?.[0]??null);} 
function registryEntries(registry={}){return Object.entries(registry||{}).map(([key,value])=>({key,...(value||{}),label:value?.label||key}));}
const NATIVE='__native__';
function selectedLanguage(){return game.settings?.get?.(MODULE_ID,'languageChatSelected')||NATIVE;}
function setSelectedLanguage(value){return game.settings?.set?.(MODULE_ID,'languageChatSelected',String(value||NATIVE));}
function speakerActorFromChatData(chatData={}){
 const speaker=chatData?.speaker??ChatMessage.getSpeaker?.()??{};
 if(speaker.token && speaker.scene)return game.scenes?.get(speaker.scene)?.tokens?.get(speaker.token)?.actor??null;
 if(speaker.actor)return game.actors?.get(speaker.actor)??null;
 return globalThis.canvas?.tokens?.controlled?.[0]?.actor??game.user?.character??null;
}
function candidateActors(user){return user?.character?[user.character]:[];}
function usersUnderstanding(language,actor,modality=null){
 const ids=new Set();for(const user of game.users??[]){
 if(canUseCrichtonisApprovalWorkflow(user)||candidateActors(user).some(a=>actorKnowsLanguage(a,language,modality==='written'?'read':null)))ids.add(user.id);
 }
 if(game.user?.id&&actorKnowsLanguage(actor,language,modality==='written'?'write':null))ids.add(game.user.id);
 return [...ids];
}
function messageContentElement(root){return root?.querySelector?.('.message-content')??root?.querySelector?.('[data-message-content]')??root;}
const loadedFonts=new Map();
function fonts(){return customFonts(game.settings.get(MODULE_ID,'customLanguageFonts')??{});}
function safeFont(lang){return fontFamily(lang?.font)+', Comet local, Segoe UI Symbol, Noto Sans Symbols 2, sans-serif';}
function alphabetFor(lang){return lang?.font?.startsWith('custom:')?fonts()[lang.font.slice(7)]?.alphabet??'pua':'pua';}
async function loadFonts(){
 for(const [id,entry] of Object.entries(fonts())){
  const prev=loadedFonts.get(id);if(prev?.path===entry.path)continue;
  try{
   const face=await new FontFace(fontFamily(customKey(id)), 'url("'+encodeURI(entry.path)+'")').load();
   if(fonts()[id]?.path!==entry.path)continue;
   if(prev)document.fonts.delete(prev.face);document.fonts.add(face);loadedFonts.set(id,{path:entry.path,face});
  }catch(err){console.warn('Crichtonis | custom language font unavailable',id,err);}
 }
}
function refreshControls(){
 for(const c of document.querySelectorAll('.cric-language-chat-control')){const parent=c.parentElement;c.remove();CrichtonisLanguageChatService.renderChatControls(parent?.parentElement??document);}
}

function applyTranslationToContent(content,language){
 const lang=CrichtonisLanguageChatService.getLanguage(language);
 return '<div class="cric-language-message"><div class="cric-language-label">'+safeHtml(lang.label||language)+'</div><div class="cric-language-cipher-text" style="font-family:'+escapeMarkup(safeFont(lang))+'">'+safeHtml(customCipher(content,alphabetFor(lang),crypto,languageGlyphs(lang)))+'</div></div>';
}
function attachTranslation(publicRoot,translation){
 if(!publicRoot||!translation?.isContentVisible||!(translation.whisper??[]).some(v=>(v.id??v)===game.user.id)&&!game.user.isGM)return false;
 const block=publicRoot.querySelector('.cric-language-message');if(!block)return false;
 const parsed=new DOMParser().parseFromString(translation.content,'text/html');const text=parsed.querySelector('.cric-language-translation-text')?.textContent;if(text==null)return false;
 let div=block.querySelector('.cric-language-inline-translation');if(!div){div=document.createElement('div');div.className='cric-language-inline-translation';block.append(div);}
 div.textContent=text;return true;
}
function chatRoot(id){return [...document.querySelectorAll('[data-message-id]')].find(x=>x.dataset.messageId===id);}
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
    game.settings.register(MODULE_ID,'languageRegistry',{name:'Crichtonis Language Registry',hint:'Active WasteMaster-owned world language/font/cipher registry.',scope:'world',config:false,type:Object,default:DEFAULT_LANGUAGE_REGISTRY,onChange:()=>refreshControls()});
    game.settings.register(MODULE_ID,'customLanguageFonts',{name:'Custom language fonts',scope:'world',config:false,type:Object,default:{},onChange:()=>{void loadFonts();refreshControls();}});
    game.settings.register(MODULE_ID,'languageChatSelected',{name:'Selected Crichtonis Chat Language',scope:'client',config:false,type:String,default:NATIVE});
    game.settings.register(MODULE_ID,'languageChatModality',{name:'Language chat modality',scope:'client',config:false,type:String,default:'conversation'});
    game.settings.registerMenu(MODULE_ID,'languageRegistryMenu',{name:'Configure Crichtonis Languages',label:'Language Fonts / Ciphers',hint:'Create tongues and register local font files; active WasteMaster only.',icon:'fas fa-language',type:CrichtonisLanguageSettingsApp,restricted:true});
  }

  static register(){ if(this._registered)return; this._registered=true; Hooks.once('ready',()=>void loadFonts()); Hooks.on('chatMessage',(chatLog,message,chatData)=>this.onChatMessage(chatLog,message,chatData)); Hooks.on('renderChatMessageHTML',(message,html)=>this.renderMessage(message,html)); Hooks.on('renderChatLog',(app,html)=>this.renderChatControls(html)); Hooks.on('renderApplicationV2',(app,element)=>{this.maybeRenderChatControls(app,element);this.renderActorLanguages(app,element)}); Hooks.on('controlToken',()=>{const c=document.querySelector('.cric-language-chat-control');if(c){const parent=c.parentElement;c.remove();this.renderChatControls(parent?.parentElement??document)}}); }
  static registry(){return mergeLanguages(game.settings?.get?.(MODULE_ID,'languageRegistry')??{},fonts());}
  static getLanguage(language){const registry=this.registry(); return registry[language]||registry[Object.keys(registry).find(k=>normalizeName(k)===normalizeName(language))]||{label:language,font:'Comet local',cipher:'local',spoken:true,written:false};}
  static options(){return registryEntries(this.registry()).sort((a,b)=>a.label.localeCompare(b.label));}
  static actorKnowsLanguage(actor, language){return actorKnowsLanguage(actor, language);}
  static optionsForActor(actor=null,{includeAll=false}={}){const opts=this.options(); if(includeAll||canUseCrichtonisApprovalWorkflow(game.user))return opts; if(!actor)return []; return [...opts.filter(o=>actorKnowsLanguage(actor,o.key)),...actorLanguageNames(actor).filter(n=>!opts.some(o=>normalizeName(canonicalName(n))===normalizeName(o.key))).map(n=>({key:n,label:n,font:'Comet local'}))];}

  static onChatMessage(chatLog,message,chatData){
    if(!game.settings?.get?.(MODULE_ID,'languageChatEnabled')) return true;
    const language=selectedLanguage();
    if(language===NATIVE||String(message??'').trim().startsWith('/')||chatData?.whisper?.length||chatData?.blind) return true;
    const lang=this.getLanguage(language);
    const actor=speakerActorFromChatData(chatData);
    const modality=game.settings.get(MODULE_ID,'languageChatModality')==='written'?'written':'conversation';
    if(modality==='written'&&!lang.written){ui.notifications.warn('This tongue has no established written form. Use speech or signals.');return false;}
    const allowPlayers=game.settings?.get?.(MODULE_ID,'languageChatAllowPlayers')!==false;
    if(!canUseCrichtonisApprovalWorkflow(game.user)){
      if(!allowPlayers) return true;
      if(!actor?.isOwner||!actorKnowsLanguage(actor,language,modality==='written'?'write':null)){
        ui.notifications?.warn?.(`${actor?.name||'Your speaker'} does not know ${lang.label||language}.`);
        return false;
      }
    }
    const plain=String(message??'').trim();
    if(!toilerExpressionAllowed(actor,language,plain)){ui.notifications.warn('Toilers may express only a single word in languages other than Crystallin. Understanding is unaffected.');return false;}
    // Native commands and private chat must retain core visibility.
    if(!plain||plain.startsWith('/')||chatData?.whisper?.length||chatData?.blind||chatData?.messageMode&&chatData.messageMode!=='publicroll') return true;
    const publicContent=applyTranslationToContent(plain,language,plain);
    const speaker=chatData?.speaker??ChatMessage.getSpeaker({actor});
    const flags={[MODULE_ID]:{languageChat:{language,modality,font:lang.font,cipher:lang.cipher,alphabet:alphabetFor(lang),splitTranslation:true,plainStored:false}}};
    const recipients=usersUnderstanding(language,actor,modality);
    void (async()=>{
      const publicMessage=await ChatMessage.create({speaker,content:publicContent,style:chatData.style,flags});
      if(recipients.length)await ChatMessage.create({speaker,whisper:recipients,content:'<div class="cric-language-translation-card"><p class="cric-language-translation-text">'+safeHtml(plain)+'</p></div>',flags:{[MODULE_ID]:{languageChatTranslation:{language,sourceMessageId:publicMessage.id}}}});
    })().catch(error=>{console.warn('Crichtonis | language delivery',error);ui.notifications.error('Language translation could not be delivered.');});
    return false;
  }
  static renderMessage(message,html){
    const root=rootElement(html);if(!root)return;
    const copy=message.getFlag?.(MODULE_ID,'languageChatTranslation');
    if(copy?.sourceMessageId&&attachTranslation(chatRoot(copy.sourceMessageId),message)){root.hidden=true;return;}
    const data=message.getFlag?.(MODULE_ID,'languageChat');if(!data?.language)return;
    const cipher=root.querySelector('.cric-language-cipher-text');if(cipher)cipher.style.fontFamily=data.font&&data.font.startsWith('custom:')?fontFamily(data.font)+', Comet local, Segoe UI Symbol, Noto Sans Symbols 2, sans-serif':safeFont(this.getLanguage(data.language));
    for(const t of game.messages??[]){if(t.getFlag?.(MODULE_ID,'languageChatTranslation')?.sourceMessageId===message.id&&attachTranslation(root,t)){const other=chatRoot(t.id);if(other)other.hidden=true;break;}}
  }
  static renderActorLanguages(app,element){
    const actor=app?.document??app?.actor;if(actor?.documentName!=='Actor'||!actor.isOwner)return;
    const root=rootElement(element);if(!root||root.querySelector('.cric-language-sheet-summary'))return;
    const target=root.querySelector('.window-content')??root;const names=actorLanguageNames(actor);if(!names.length)return;
    const div=document.createElement('div');div.className='cric-language-sheet-summary';div.setAttribute('aria-label','Known languages');
    for(const name of names){const span=document.createElement('span');span.textContent=name+' ';const glyph=document.createElement('b');glyph.style.fontFamily=safeFont(this.getLanguage(canonicalName(name)));glyph.textContent=Array.from(languageGlyphs(this.getLanguage(canonicalName(name)))||(alphabetFor(this.getLanguage(canonicalName(name)))==='latin'?'ABG':'\ue000\ue007\ue00c')).slice(0,3).join('');glyph.setAttribute('aria-hidden','true');span.append(glyph);div.append(span);}target.append(div);
  }
  static maybeRenderChatControls(app,element){const id=app?.id||app?.constructor?.name||''; if(/chat/i.test(id)) this.renderChatControls(element);}
  static renderChatControls(html){
    const root=rootElement(html); if(!root||root.querySelector('.cric-language-chat-control'))return; const form=root.querySelector('#chat-form')||root.querySelector('form'); if(!form)return; const actor=speakerActorFromChatData({}); const opts=[{key:NATIVE,label:'Out of character / native chat'},...this.optionsForActor(actor)]; const selected=selectedLanguage(); if(!opts.some(o=>o.key===selected))void setSelectedLanguage(NATIVE); const options=opts.map(o=>`<option value="${safeHtml(o.key)}" ${o.key===selected?'selected':''}>${safeHtml(o.label||o.key)}</option>`).join(''); const control=document.createElement('div'); control.className='cric-language-chat-control'; control.innerHTML=`<label>Language</label><select class="cric-chat-language-select">${options}</select><select class="cric-chat-language-modality" aria-label="Language form"><option value="conversation">Speech / signals</option><option value="written">Written</option></select>${activeWM()?'<button type="button" class="cric-configure-languages"><i class="fas fa-language"></i></button>':''}`; form.prepend(control); const modality=control.querySelector('.cric-chat-language-modality');if(modality){modality.value=game.settings.get(MODULE_ID,'languageChatModality');modality.addEventListener('change',ev=>game.settings.set(MODULE_ID,'languageChatModality',ev.currentTarget.value));} control.querySelector('select')?.addEventListener('change',ev=>setSelectedLanguage(ev.currentTarget.value)); control.querySelector('.cric-configure-languages')?.addEventListener('click',ev=>{ev.preventDefault(); this.openSettingsDialog();});
  }

  static async openSettingsDialog(){
    if(!activeWM())return ui.notifications.warn('Only the active WasteMaster can register languages and fonts.');
    const registry=this.registry(),custom=fonts();
    const v=await readForm('Languages and Fonts','<form><p>Create a tongue, register an original or properly licensed font in the Foundry Data directory, or edit a display profile. A language does not grant knowledge until its Item is on an Actor.</p><label>Action<select name="action"><option value="add">Create a language</option><option value="edit">Edit a language</option><option value="font">Register / update local font</option><option value="item">Create matching world Language Item</option></select></label><label>Existing tongue<select name="key">'+this.options().map(o=>'<option value="'+safeHtml(o.key)+'">'+safeHtml(o.label)+'</option>').join('')+'</select></label><p>Registered font faces: '+safeHtml([...FONT_OPTIONS,...Object.values(custom).map(f=>f.label)].join(', '))+'</p></form>',['action','key'],'Continue');
    if(!v)return;
    if(v.action==='font'){
      const f=await CricDialogV2.wait({window:{title:'Register custom language font'},content:'<form><p>Upload a font to this world or use an existing Foundry Data-relative path. The font must be your own or licensed for the intended use. No remote imports.</p><label>Stable ID (lowercase letters, digits, hyphens)<input name="id"></label><label>Display name<input name="label"></label><label>Upload original or licensed font (optional)<input name="upload" type="file" accept=".woff,.woff2,.ttf,.otf"></label><label>Existing relative font file (if not uploading)<input name="path" placeholder="fonts/my-tongue.woff2"></label><label>Glyph mapping<select name="alphabet"><option value="latin">Latin A–Z/2–9 mapped to exotic symbols</option><option value="pua">Private Use U+E000–E01F</option></select></label><label>License or ownership note<textarea name="license"></textarea></label><label><input type="checkbox" name="confirm"> I have permission to use and serve this font</label></form>',buttons:[{action:'register',label:'Register font',default:true,callback:(_ev,b)=>{const el=b.form.elements;return {id:el.id.value,label:el.label.value,path:el.path.value,alphabet:el.alphabet.value,license:el.license.value,confirm:el.confirm.checked,upload:el.upload.files[0]??null};}},{action:'cancel',label:'Cancel'}],rejectClose:false});
      if(!f?.confirm||!activeWM())return;
      const id=f.id.trim();
      let local=f.path.trim();
      if(f.upload){
        const ext=f.upload.name.match(/\.(woff2?|ttf|otf)$/i)?.[1]?.toLowerCase();
        if(!ext||f.upload.size>5*1024*1024||!f.upload.size)throw Error('Select a supported font file under 5 MB.');
        const directory='worlds/'+game.world.id,filename='comet-font-'+id+'-'+foundry.utils.randomID()+'.'+ext;
        local=directory+'/'+filename;
        fontEntry(id,{...f,path:local});
        try{await new FontFace(fontFamily(customKey(id)),await f.upload.arrayBuffer()).load();}catch{throw Error('The selected file is not a loadable font.');}
        const picker=foundry.applications.apps.FilePicker.implementation;
        const uploaded=await picker.upload('data',directory,new File([f.upload],filename,{type:f.upload.type}),{}, {notify:false});
        if(!uploaded||uploaded.error||!uploaded.path)throw Error('Foundry could not upload this font. Place it in the Data directory and register its relative path.');
        local=decodeURI(uploaded.path);
      }
      const entry=fontEntry(id,{...f,path:local});
      const face=await new FontFace(fontFamily(customKey(id)),'url("'+encodeURI(entry.path)+'")').load().catch(()=>null);
      if(!face)return ui.notifications.warn('The font could not be loaded. Verify the local path, file format and Foundry file access.');
      return serialFor('language-registry',async()=>{if(!activeWM())return;const current=fonts();await game.settings.set(MODULE_ID,'customLanguageFonts',{...current,[id]:entry});await loadFonts();ui.notifications.info('Font registered. Select it on a language.');});
    }
    if(v.action==='item'){
      const l=registry[v.key];if(!l)return;
      if(!activeWM())return;const existing=game.items.find(i=>i.type==='language'&&normalizeName(i.name)===normalizeName(v.key));
      if(existing)return existing.sheet.render({force:true});
      const item=await Item.create({name:v.key,type:'language',system:{spoken:l.spoken,read:l.written,write:l.written,chatFont:l.font,chatCipher:l.cipher,description:safeHtml(l.notes??'')}});
      return item?.sheet?.render({force:true});
    }
    const adding=v.action==='add',entry=adding?{label:'',font:'Comet local',spoken:true,written:false,region:'',notes:''}:registry[v.key];if(!entry)return;
    const fontOpts=[...FONT_OPTIONS.map(f=>[f,f]),...Object.entries(custom).map(([id,f])=>[customKey(id),f.label])];
    const w=await readForm(adding?'Create custom language':'Edit language display','<form>'+(adding?'<label>Stable language name<input name="key"></label>':'<p>Stable name: '+safeHtml(v.key)+'</p>')+'<label>Display label<input name="label" value="'+safeHtml(entry.label)+'"></label><label>Font<select name="font">'+fontOpts.map(([id,label])=>'<option value="'+safeHtml(id)+'" '+(entry.font===id?'selected':'')+'>'+safeHtml(label)+'</option>').join('')+'</select></label><label>Symbol palette (optional)<textarea name="glyphs" placeholder="Leave blank for default">'+safeHtml(entry.glyphs??'')+'</textarea></label><p class="hint">Default/current preview: '+safeHtml(languageGlyphs(entry)||'Font glyph mapping')+'. Enter 2–64 distinct printable symbols; clear to reset.</p><label><input name="spoken" type="checkbox" '+(entry.spoken?'checked':'')+'> Speech / signals</label><label><input name="written" type="checkbox" '+(entry.written?'checked':'')+'> Written form</label><label>Region or society<input name="region" value="'+safeHtml(entry.region)+'"></label><label>Description / notes<textarea name="notes">'+safeHtml(entry.notes)+'</textarea></label><label><input name="makeItem" type="checkbox" '+(adding?'checked':'')+'> Create matching world Language Item if absent</label></form>',['key','label','font','glyphs','spoken','written','region','notes','makeItem']);
    if(!w)return;
    const key=adding?w.key.trim():v.key;
    return serialFor('language-registry',async()=>{
      if(!activeWM())return;
      const latest=this.registry(),allFonts=fonts();
      if(!validLanguageKey(key,latest)||adding&&Object.hasOwn(latest,key))throw Error('Choose a unique stable language name. Existing names cannot be overwritten by Create.');
      const next=normalizeLanguage(key,w,allFonts);
      // Canonical language names remain stable. Only presentation can be edited for canon entries.
      if(DEFAULT_LANGUAGE_REGISTRY[key]){next.spoken=DEFAULT_LANGUAGE_REGISTRY[key].spoken;next.written=DEFAULT_LANGUAGE_REGISTRY[key].written;}
      await game.settings.set(MODULE_ID,'languageRegistry',{...latest,[key]:next});
      if(w.makeItem&&!game.items.some(i=>i.type==='language'&&normalizeName(i.name)===normalizeName(key)))await Item.create({name:key,type:'language',system:{spoken:next.spoken,read:next.written,write:next.written,chatFont:next.font,chatCipher:next.cipher,description:safeHtml(next.notes)}});
      ui.notifications.info('Language saved. Assign the Language Item to the appropriate actors.');
      return next;
    });
  }
}
