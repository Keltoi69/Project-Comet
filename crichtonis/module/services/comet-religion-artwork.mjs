import {activeWM,serialFor} from './comet-integrity.mjs';
import {readForm} from './comet-form-service.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
import {matchArtworkFiles,artPagePlan,worldReligionTarget,validLocalArtworkPath,artworkSubjects,journalArtworkSlots,packagedArtworkPaths,sameArtworkPlan} from './comet-religion-artwork-contract.mjs';
const e=x=>foundry.utils.escapeHTML(String(x??''));
function safeFolder(path){return typeof path==='string'&&path.length<=400&&!/[:?#\\\u0000-\u001f]/.test(path)&&!path.startsWith('/')&&path.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!x.includes('%'));}
export async function openReligionArtwork(){
 if(!activeWM())return ui.notifications.warn('Active WasteMaster only.');
 const response=await fetch('systems/crichtonis/data/religion-artwork.json');
 if(!response.ok)throw Error('Religion artwork catalogue unavailable.');
 const catalog=await response.json();
 const v=await readForm('Religion journal artwork','<form><p>Synchronize the author-supplied illustrations included with Crichtonis, or preview local PNG/JPEG/WebP replacements from a Foundry Data folder. Only identified imported world journals are updated; compendiums, existing text and permissions remain unchanged.</p><label>Artwork source<select name="source"><option value="packaged">Current system illustrations</option><option value="local">Local Foundry Data folder</option></select></label><label>Local folder (only needed for local images)<input name="folder" placeholder="art/religions"></label><label><input type="checkbox" name="replace"> Replace only previously managed religion artwork pages</label></form>',['source','folder','replace'],'Preview');
 if(!v)return;
 let matches;
 if(v.source==='packaged'){
  matches=packagedArtworkPaths(catalog);
  // Verify assets exist before presenting a write plan.
  for(const src of new Set(Object.values(matches.assigned))){
   const head=await fetch(src,{method:'HEAD'});
   if(!head.ok&&(![405,501].includes(head.status)||!(await fetch(src)).ok))throw Error('Packaged religion artwork unavailable: '+src);
  }
 }else{
  if(!safeFolder(v.folder))throw Error('Enter a relative Foundry Data folder without traversal or a URL.');
  const browse=await foundry.applications.apps.FilePicker.implementation.browse('data',v.folder,{extensions:['.png','.jpg','.jpeg','.webp']});
  const paths=Array.from(browse.files??[]).filter(validLocalArtworkPath);matches=matchArtworkFiles(catalog,paths);
 }
 if(matches.conflicts.length)throw Error('Ambiguous artwork filenames: '+matches.conflicts.map(x=>String(x)).join(', ')+'. No journals changed.');
 const plans=[];
 for(const doc of game.journal??[]){
  const match=worldReligionTarget(doc,catalog);if(!match)continue;
  for(const {subject,target} of journalArtworkSlots(catalog,match.subject,match.target)){
   const src=matches.assigned[subject.key];if(!src)continue;
   const plan=artPagePlan(doc.pages,subject,target,src,{replace:v.replace});
   plans.push({doc,subject,target,src,plan});
  }
 }
 if(!plans.length)return ui.notifications.info('No matching imported religion journal/artwork pairs. Import the corresponding compendium entries first.');
 const changed=plans.filter(x=>['create','replace'].includes(x.plan.operation));
 const content='<p>Matched '+e(Object.keys(matches.assigned).length)+' of '+e(artworkSubjects(catalog).length)+' images; '+e(new Set(plans.map(x=>x.doc.id)).size)+' existing world journals, '+e(changed.length)+' changes. Unmatched names are not guessed. Existing lore, permissions and unmarked artwork remain unchanged.</p><ul>'+plans.map(({doc,plan,src})=>'<li>'+e(doc.name)+' — '+e(plan.operation)+' — '+e(src)+'</li>').join('')+'</ul>'+(matches.unmatched.length?'<p>Unmatched files: '+e(matches.unmatched.join(', '))+'</p>':'')+'<p>Missing subjects: '+e(matches.missing.join(', ')||'none')+'</p>';
 if(!changed.length){ui.notifications.info('No new artwork changes.');return;}
 if(!await confirmCricDialog({title:'Confirm religion journal artwork',content}))return;
 return serialFor('religion-artwork-world',async()=>{
  if(!activeWM())throw Error('Active WasteMaster changed; reopen.');
  // Revalidate all destinations before any write. No locking or ownership changes.
  for(const row of changed){
   const current=game.journal.get(row.doc.id);
   const match=worldReligionTarget(current,catalog);
   if(!current||match?.target.uuid!==row.target.uuid||!sameArtworkPlan(artPagePlan(current.pages,row.subject,row.target,row.src,{replace:v.replace}),row.plan))throw Error('A journal changed during preview; reopen before writing.');
  }
  let done=0;
  try{for(const row of changed){
   if(!activeWM())throw Error('Active WasteMaster changed.');
   const doc=game.journal.get(row.doc.id);
   if(!doc||worldReligionTarget(doc,catalog)?.target.uuid!==row.target.uuid)throw Error('Journal identity changed during write.');
   const fresh=artPagePlan(doc.pages,row.subject,row.target,row.src,{replace:v.replace});if(!sameArtworkPlan(fresh,row.plan))throw Error('Journal changed during write.');
   if(fresh.operation==='create'){const created=await doc.createEmbeddedDocuments('JournalEntryPage',[fresh.data],{keepId:true});if(created.length!==1||created[0].id!==fresh.data._id||created[0].src!==row.src)throw Error('New artwork readback differs.');}
   else{const updated=await doc.updateEmbeddedDocuments('JournalEntryPage',[{_id:fresh.id,...fresh.data}]);if(updated.length!==1||updated[0].src!==row.src)throw Error('Artwork update readback differs.');}
   done++;
  }}catch(err){throw Error('Updated '+done+' of '+changed.length+' artwork pages; inspect current pages and rerun preview. '+err.message);}
  ui.notifications.info('Artwork added to '+done+' imported religion journal pages.');
 });
}
