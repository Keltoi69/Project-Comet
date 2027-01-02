import {normalizeActorLanguages} from '../data/comet-actor-languages.mjs';
import {itemDenied} from './comet-integrity.mjs';
export const DEFAULT_LANGUAGE_REGISTRY = {
  "Trade Talk": {
    "label": "Trade Talk",
    "font": "Comet trade",
    "cipher": "trade",
    "spoken": true,
    "written": true,
    "sourceStatus": "canon",
    "region": "",
    "notes": "A degraded trade language used for trade and documenting goods movement."
  },
  "Kings": {
    "label": "Kings",
    "font": "Comet kings",
    "cipher": "kings",
    "spoken": true,
    "written": true,
    "sourceStatus": "canon",
    "region": "",
    "notes": "Language of the Laurience Ascendancy, remembered as Kings English."
  },
  "Mystongue": {
    "label": "Mystongue",
    "font": "Comet mystongue",
    "cipher": "mystongue",
    "spoken": true,
    "written": true,
    "sourceStatus": "canon",
    "region": "",
    "notes": "A complex and descriptive language prone toward metaphor and poetic expression."
  },
  "Crystallin": {
    "label": "Crystallin",
    "font": "Comet crystallin",
    "cipher": "crystallin",
    "spoken": false,
    "written": true,
    "sourceStatus": "canon",
    "region": "",
    "notes": "A Toiler language of gestures, limited psychic intent, and pictorial glyphs."
  },
  "Buzz": {
    "label": "Buzz",
    "font": "Comet buzz",
    "cipher": "buzz",
    "spoken": true,
    "written": false,
    "sourceStatus": "canon",
    "region": "",
    "notes": "A language of clicks, gestures, and smells used by insectoids between hives."
  },
  "Squamch": {
    "label": "Squamch",
    "font": "Comet squamch",
    "cipher": "squamch",
    "spoken": true,
    "written": false,
    "sourceStatus": "canon",
    "region": "",
    "notes": "A language made of smells mirroring the world’s plants and fruits."
  },
  "01001100 01100001 01101110 01100111 01110101 01100001 01100111 01100101": {
    "label": "01001100 01100001 01101110 01100111 01110101 01100001 01100111 01100101",
    "font": "Comet binary",
    "cipher": "binary",
    "spoken": false,
    "written": true,
    "sourceStatus": "canon",
    "region": "",
    "notes": "A language of numbers used by some to communicate with mechanical lifeforms. "
  },
  "Beast": {
    "label": "Beast",
    "font": "Comet beast",
    "cipher": "beast",
    "spoken": true,
    "written": false,
    "sourceStatus": "canon",
    "region": "",
    "notes": "A  language mirroring the animal methods of communication in the New World, fully understood only by animals themselves."
  },
  "Broken Trade Talk": {
    "label": "Broken Trade Talk",
    "font": "Comet broken-trade",
    "cipher": "broken-trade",
    "spoken": true,
    "written": false,
    "sourceStatus": "canon",
    "region": "",
    "notes": "Broken spoken Trade Talk, only available to Insectoids through the One of a Kind feat."
  },
  "Local Language (WM Generated)": {
    "label": "Local Language (WM Generated)",
    "font": "Comet local",
    "cipher": "local",
    "spoken": true,
    "written": false,
    "sourceStatus": "canon",
    "region": "",
    "notes": "Template for WasteMaster-created local, settlement, enclave, or regional languages. Set spoken/read/write per the settlement."
  },
  "Ancient Kings": {
    "label": "Ancient Kings",
    "font": "Comet ancient-kings",
    "cipher": "ancient-kings",
    "spoken": true,
    "written": true,
    "sourceStatus": "canon",
    "region": "",
    "notes": "Formal old-world Kings used in preserved records, Prime enclaves, and ancient documents."
  },
  "Modern Kings": {
    "label": "Modern Kings",
    "font": "Comet modern-kings",
    "cipher": "modern-kings",
    "spoken": true,
    "written": true,
    "sourceStatus": "canon",
    "region": "",
    "notes": "Modern degraded or locally adapted Kings used by some settlements and travelers."
  }
};
export const FONT_OPTIONS = ["Comet trade", "Comet kings", "Comet mystongue", "Comet crystallin", "Comet buzz", "Comet squamch", "Comet binary", "Comet beast", "Comet broken-trade", "Comet local", "Comet ancient-kings", "Comet modern-kings"];
export function normalizeName(value=''){return String(value??'').trim().toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();}
const BINARY=Object.keys(DEFAULT_LANGUAGE_REGISTRY).find(k=>k.startsWith('01001100'));
export function actorLanguageNames(actor){
 const items=Array.from(actor?.items??[]).filter(i=>i.type==='language');
 const actual=items.filter(i=>!itemDenied(i)).map(i=>i.name);
 const mirrors=normalizeActorLanguages(actor?.system?.languages).map(x=>x.name).filter(n=>!items.some(i=>[i.name,i.flags?.crichtonis?.localLanguageTemplate].some(v=>normalizeName(canonicalName(v))===normalizeName(canonicalName(n)))));
 return [...new Set([...actual,...mirrors].filter(Boolean))];
}
export function canonicalName(value){return /^(machine cant|binary)$/i.test(String(value))?BINARY:String(value??'').trim();}
export function actorKnowsLanguage(actor,language,modality=null){
 const wanted=normalizeName(canonicalName(language));if(!wanted)return false;
 const owned=Array.from(actor?.items??[]).filter(i=>i.type==='language'&&normalizeName(canonicalName(i.name))===wanted);
 if(owned.length)return owned.some(i=>!itemDenied(i)&&(!modality||i.system?.[modality]===true));
 const renamed=Array.from(actor?.items??[]).some(i=>i.type==='language'&&i.flags?.crichtonis?.localLanguageTemplate&&normalizeName(canonicalName(i.flags.crichtonis.localLanguageTemplate))===wanted);
 if(renamed)return false;
 const mirror=normalizeActorLanguages(actor?.system?.languages).find(row=>normalizeName(canonicalName(row.name))===wanted);
 return !!mirror&&(!modality||mirror[modality]===true);

}
// Random independent glyphs, not a reversible alphabet substitution. Public records never contain the original text.
export function cipherText(text){
 const words=String(text??'').trim().split(/\s+/u).filter(Boolean);
 return words.map(w=>Array.from(crypto.getRandomValues(new Uint8Array(Math.min(24,Math.max(2,Array.from(w).length))))).map(v=>String.fromCodePoint(0xe000+(v&31))).join('')).join(' ');
}
