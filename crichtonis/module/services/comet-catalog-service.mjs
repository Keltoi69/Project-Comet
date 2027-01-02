// D184: optional browse-only reference service. It never copies or grants an Item.
import {readForm} from './comet-form-service.mjs';
import {activeWM} from './comet-integrity.mjs';
const PACK='crichtonis-gear-box.catalog',SETTING='cometCatalogBookmarks';
const esc=s=>foundry.utils.escapeHTML(String(s??''));
const strip=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#x27;/g,"'").replace(/&quot;/g,'"');
function cell(html,label){return strip(String(html).match(new RegExp('<th>'+label+'</th>\\s*<td>(.*?)</td>','is'))?.[1]??'').trim()}
export function catalogRow(doc){
 const f=doc.flags?.crichtonis??{},p=Array.from(doc.pages??[])[0],html=p?.text?.content??'';
 return {id:doc.id??doc._id,name:doc.name,doc,category:cell(html,'Category'),type:cell(html,'Type'),value:cell(html,'Value'),purpose:cell(html,'Quick Note'),source:String(f.sourceWorkingManuscript??'')+' T'+String(f.table??'')+' R'+String(f.row??''),role:f.cometCatalogRole??'base-reference',targets:[...(f.cometBaseSourceUuid?[f.cometBaseSourceUuid]:[]),...(f.cometCategoryTargets??[]),...(f.cometOptionalVariantUuid?[f.cometOptionalVariantUuid]:[])]};
}
export function filterCatalog(rows,{query='',category='',purpose='',profession='',source='',bookmarksOnly=false,bookmarks=[]}={}){
 const norm=s=>String(s??'').toLowerCase().trim();
 return rows.filter(r=>(!category||r.category===category)&&(!bookmarksOnly||bookmarks.includes(r.id))&&norm([r.name,r.type,r.category,r.value,r.purpose,r.source].join(' ')).includes(norm(query))&&norm(r.purpose).includes(norm(purpose))&&norm([r.name,r.category,r.purpose].join(' ')).includes(norm(profession))&&norm(r.source).includes(norm(source))).sort((a,b)=>a.name.localeCompare(b.name));
}
export function registerCatalogSettings(){
 game.settings.register('crichtonis',SETTING,{scope:'client',config:false,type:Array,default:[]});
}
export async function openGearCatalog(defaults={}){
 if(!game.modules.get('crichtonis-gear-box')?.active)return ui.notifications.info('The optional Gear Box is not enabled. The base compendium search remains available.');
 const pack=game.packs.get(PACK);if(!pack)return ui.notifications.warn('Gear Box catalog pack is unavailable.');
 // Native compendium ownership governs loading, and each record remains a JournalEntry, not a grant.
 const all=(await pack.getDocuments()).filter(d=>d.flags?.crichtonis?.cometCatalogReference===true&&(game.user.isGM||d.testUserPermission?.(game.user,'OBSERVER'))).map(catalogRow);
 const bookmarks=game.settings.get('crichtonis',SETTING)??[];
 const cats=[...new Set(all.map(r=>r.category).filter(Boolean))].sort();
 const filters=await readForm('Gear Box — Appendix K','<form><p>Browse optional reference records. Searches and bookmarks never change inventory. Profession matches source wording, not inferred class restrictions.</p><label>Search<input name="query" value="'+esc(defaults.query)+'"></label><label>Category<select name="category"><option value="">All</option>'+cats.map(c=>'<option '+(defaults.category===c?'selected ':'')+'value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label><label>Purpose text<input name="purpose" value="'+esc(defaults.purpose)+'"></label><label>Profession text<input name="profession" value="'+esc(defaults.profession)+'"></label><label>Source / table / row<input name="source" value="'+esc(defaults.source)+'"></label><label><input type="checkbox" name="bookmarksOnly" '+(defaults.bookmarksOnly?'checked':'')+'> Bookmarked only</label></form>',['query','category','purpose','profession','source','bookmarksOnly'],'Search');if(!filters)return;
 const results=filterCatalog(all,{...filters,bookmarks});
 const pick=await readForm('Gear Box — '+results.length+' references','<form><p>Choose an entry. Displayed values are canonical references; availability, quality and exchange remain WM-confirmed.</p><label>Entry<select name="id">'+results.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' · '+esc(r.category)+' · '+esc(r.value)+(bookmarks.includes(r.id)?' ★':'')+'</option>').join('')+'</select></label><label>Action<select name="mode"><option value="open">Open catalog reference</option><option value="source">Inspect actual source link(s)</option><option value="bookmark">Toggle local bookmark</option><option value="refine">Refine filter</option></select></label></form>',['id','mode'],'Continue');if(!pick)return;
 if(pick.mode==='refine')return openGearCatalog(filters);
 const row=results.find(r=>r.id===pick.id);if(!row)return ui.notifications.info('No matching references; refine filters.');
 if(pick.mode==='bookmark'){await game.settings.set('crichtonis',SETTING,bookmarks.includes(row.id)?bookmarks.filter(id=>id!==row.id):[...bookmarks,row.id]);return openGearCatalog(filters);}
 if(pick.mode==='open')return row.doc.sheet.render(true);
 if(pick.mode==='source'){
  const docs=(await Promise.all(row.targets.map(u=>fromUuid(u).catch(()=>null)))).filter(d=>d&&(game.user.isGM||d.testUserPermission?.(game.user,'OBSERVER')));
  if(!docs.length)return ui.notifications.warn('No permitted source available. The catalog reference remains readable.');
  const c=await readForm('Source references — '+row.name,'<form><p>Reference inspection only; no bulk grant.</p><select name="uuid">'+docs.map(d=>'<option value="'+esc(d.uuid)+'">'+esc(d.name)+'</option>').join('')+'</select></form>',['uuid'],'Open');return docs.find(d=>d.uuid===c?.uuid)?.sheet.render(true);
 }
}
