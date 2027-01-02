import {showCricDialog} from '../utils/dialog-v14.mjs';

export function formValues(form,keys){
 return Object.fromEntries(keys.map(k=>{const control=form.elements.namedItem(k);return [k,control?.type==='checkbox'?control.checked:control?.value??''];}));
}
export function readForm(title,content,keys,label='Confirm'){
 return new Promise(resolve=>showCricDialog({title,content,buttons:{ok:{label,callback:h=>{const f=(h[0]??h).querySelector('form');resolve(formValues(f,keys)) }},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
}
