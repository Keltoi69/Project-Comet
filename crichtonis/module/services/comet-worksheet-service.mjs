// D185: source-linked blank aids, not an economic or crafting rules engine.
import {readForm} from './comet-form-service.mjs';
import {activeWM} from './comet-integrity.mjs';
const esc=v=>foundry.utils.escapeHTML(String(v??''));
export const WORKSHEETS=Object.freeze({
 vendor:{label:'Vendor preparation worksheet',type:'vendorServiceRegister',sourceReference:'D185; WM T59; GB T51',fields:{settlement:'',service:'Source-listed goods/services; no automatic stock.',availability:'Quote, currency, quantity and quality to be confirmed separately.',receiptRefs:''}},
 workbench:{label:'Workbench planning worksheet',type:'workbenchRecord',sourceReference:'D185; WM T59; GB T51',fields:{recipe:'',materials:'Record actual material UUID, amount and source.',tools:'Record owned tool and prerequisites.',successes:'Actual earned successes only.',target:'Source-confirmed target, no defaults.',cost:'Separate confirmed quote and currency.',outcome:'Record actual outcome and receipt reference.'}}
});
export async function openWorksheet(sourceUuid=""){
 if(!activeWM())return ui.notifications.warn('WasteMaster creates private worksheets.');
 const v=await readForm('Vendor and workbench worksheets','<form><p>Printable blank worksheets are in the WM tools compendium. Create an editable private planning copy linked to an existing source; it grants nothing.</p><label>Worksheet<select name="kind">'+Object.entries(WORKSHEETS).map(([k,w])=>'<option value="'+k+'">'+esc(w.label)+'</option>').join('')+'</select></label><label>Title<input name="title"></label><label>Source document UUID (existing recipe, Actor, settlement or equipment)<input name="uuid" value="'+esc(sourceUuid)+'"></label></form>',['kind','title','uuid'],'Create draft');
 if(!v||!WORKSHEETS[v.kind]||!v.title.trim())return;
 const d=await fromUuid(v.uuid).catch(()=>null);if(!d)return ui.notifications.warn('Choose an existing source document UUID.');
 const w=WORKSHEETS[v.kind],j=await JournalEntry.create({name:v.title.trim(),ownership:{default:0},flags:{crichtonis:{cometJournalKind:'structuredRecord',cometWorksheet:true}},pages:[]});if(!j)return;
 const [page]=await j.createEmbeddedDocuments('JournalEntryPage',[{name:w.label,type:w.type,ownership:{default:-1},system:{sourceUuid:d.uuid,sourceReference:w.sourceReference,...w.fields}}]);return page?.sheet.render(true);
}
