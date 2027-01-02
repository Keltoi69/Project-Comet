import {DEFAULT_LANGUAGE_REGISTRY,FONT_OPTIONS,normalizeName} from './comet-language-contract.mjs';
// Only local Foundry-hosted font assets, never arbitrary CSS/remote URLs.
export function validFontPath(path){
 return typeof path==='string'&&path.length<=300&&/^(?:[A-Za-z0-9_ -]+\/)*[A-Za-z0-9_ -]+\.(?:woff2?|ttf|otf)$/i.test(path)&&!path.split('/').some(p=>p.trim()==='');
}
export function fontEntry(id,entry){
 if(!/^[a-z][a-z0-9-]{1,47}$/.test(id)||!validFontPath(entry?.path)||!['pua','latin'].includes(entry.alphabet)||typeof entry.label!=='string'||!entry.label.trim()||entry.label.length>80||typeof entry.license!=='string'||!entry.license.trim()||entry.license.length>240)throw Error('Supply a unique font ID, valid local font path, glyph set and license/ownership note.');
 return {label:entry.label.trim(),path:entry.path,alphabet:entry.alphabet,license:entry.license.trim()};
}
export function customFonts(raw={}){
 const out={};for(const [id,entry] of Object.entries(raw??{})){try{out[id]=fontEntry(id,entry);}catch{}}
 return out;
}
export const customKey=id=>'custom:'+id;
export const fontFamily=key=>FONT_OPTIONS.includes(key)?key:/^custom:[a-z][a-z0-9-]{1,47}$/.test(key)?'Comet custom '+key.slice(7):'Comet local';
export function validLanguageKey(key,registry){
 if(typeof key!=='string'||key.length>100||!normalizeName(key)||/[.<>\u0000-\u001f]/.test(key)||['__proto__','constructor','prototype','__native__'].includes(key.toLowerCase()))return false;
 return !Object.keys(registry).some(k=>normalizeName(k)===normalizeName(key)&&k!==key);
}
export const DEFAULT_GLYPH_BANKS=Object.freeze({
 trade:'⊕⌑⊥⊞⋈⊙⌖⊗⊓⊔⊢⊣⌘⌗⊡⊛⌬⊠◇○',
 kings:'ϟϞϠϘΦΨΩΔΛΞΘΓΣΠϡϛϝϙϗ',
 'ancient-kings':'ᚠᚱᚷᛟᛞᛝᛉᚺᛏᛒᚹᚾᛃᛇᛗᛚᛜᚲ',
 'modern-kings':'⊏⌬⊡⊐⋔⌖⊑⊒⌗⌘⊙⌑⊞⊟⊠⊢⊣⊥',
 mystongue:'☽✧⟡⁂∿☼✦✴✺✵✷✹❋❈✶✸◌◍⋆',
 crystallin:'◈⬡◇⟐⧫⬢△▽▱◊⬟⬠⬣◬◭◮◐◑',
 buzz:'╎┆⋮⠿⠶⠓⠗⠟⠺⠞⠫⠳⠙⠹⠇⠼⠚⠵',
 squamch:'❧❦♧✿⸙⁕❀❁❃❄❋✾✽✻✼✽❊✤',
 binary:'01',
 beast:'⋀⋁⟋⟍⋒⋓⋔⋕⌁⌇⌃⌄⟑⟒⟓⟔',
 'broken-trade':'¬⌐×∴÷⁝⸮⊘⊖⊗⟂⊿⋇⋄⊚◇⊓⊔',
 local:'⟐⋈⌁⌘✣⌑⟁◈◉⊛⊚⧫⊙⌬✧⁂'
});
export function normalizeGlyphs(value=''){
 const s=String(value??'').trim();if(!s)return '';
 const a=[...new Set(Array.from(s.replace(/\s/gu,'')))];
 if(a.length<2||a.length>64||a.some(c=>/[<>&\p{Cc}\p{Cf}\p{M}]/u.test(c)))throw Error('Enter 2–64 distinct printable symbols (no control characters, markup or combining marks). Leave blank to restore defaults.');
 return a.join('');
}
export function languageGlyphs(lang){
 return normalizeGlyphs(lang?.glyphs??'')||(!lang?.font?.startsWith('custom:')?DEFAULT_GLYPH_BANKS[lang?.cipher]??DEFAULT_GLYPH_BANKS.local:'');
}
export function normalizeLanguage(key,entry,fonts){
 if(!validLanguageKey(key,DEFAULT_LANGUAGE_REGISTRY))throw Error('Invalid or duplicate language name.');
 const existing=Object.hasOwn(DEFAULT_LANGUAGE_REGISTRY,key)?DEFAULT_LANGUAGE_REGISTRY[key]:null;
 if(!entry||typeof entry!=='object')throw Error('Invalid language entry.');
 const font=FONT_OPTIONS.includes(entry.font)||entry.font?.startsWith('custom:')&&Object.hasOwn(fonts,entry.font.slice(7))?entry.font:existing?.font??'Comet local';
 return {label:String(entry.label||key).trim().slice(0,100),font,glyphs:normalizeGlyphs(entry.glyphs??''),cipher:font.startsWith('custom:')?'custom':existing?.cipher??'local',spoken:entry.spoken!==false,written:entry.written===true,sourceStatus:existing?.sourceStatus??'WM-created',region:String(entry.region??'').slice(0,120),notes:String(entry.notes??'').slice(0,1000)};
}
export function mergeLanguages(raw,fonts){
 const out=structuredClone(DEFAULT_LANGUAGE_REGISTRY);
 for(const [key,entry] of Object.entries(raw??{})){
  if(!validLanguageKey(key,out))continue;
  try{out[key]=normalizeLanguage(key,entry,fonts);}catch{}
 }
 return out;
}
// Random marks; custom fonts may map normal Latin characters rather than PUA.
// Public output never stores or substitutes the actual input letters.
export function customCipher(text,alphabet='pua',rng=crypto,glyphs=''){
 const chars=Array.from(normalizeGlyphs(glyphs)||(alphabet==='latin'?'ABCDEFGHJKLMNPQRSTUVWXYZ23456789':Array.from({length:32},(_,i)=>String.fromCodePoint(0xe000+i)).join('')));
 return String(text??'').trim().split(/\s+/u).filter(Boolean).map(w=>Array.from(rng.getRandomValues(new Uint8Array(Math.min(24,Math.max(2,Array.from(w).length)))),v=>chars[v%chars.length]).join('')).join(' ');
}
