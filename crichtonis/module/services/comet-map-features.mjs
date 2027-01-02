import {validateMapDraft,stagingMapReady,mapReceiptFor,sceneMapFingerprint} from './comet-map-draft.mjs';
import {readForm} from './comet-form-service.mjs';
import {activeWM,serialFor} from './comet-integrity.mjs';
import {confirmCricDialog} from '../utils/dialog-v14.mjs';
import {CometCoverService} from './comet-cover-service.mjs';
const kinds=['wall','door','light','region','cover'],id=/^[a-zA-Z0-9]{16}$/;
const e=s=>foundry.utils.escapeHTML(String(s??''));
const finite=a=>a.every(Number.isFinite);
export function validateFeatures(draft,payload){
 validateMapDraft(draft);
 if(payload?.version!==1||payload.draftId!==draft.id||payload.sha256!==draft.sha256||!Array.isArray(payload.features)||payload.features.length>1000)throw Error('Feature suggestions do not match the draft image.');
 const ids=new Set(),inside=(x,y)=>x>=0&&y>=0&&x<=draft.width&&y<=draft.height;
 for(const f of payload.features){
  if(!id.test(f.id)||ids.has(f.id)||!kinds.includes(f.type)||!f.label?.trim())throw Error('Invalid map feature identity.');
  if(['wall','door'].includes(f.type)){if(!Array.isArray(f.c)||f.c.length!==4||!finite(f.c)||!inside(...f.c.slice(0,2))||!inside(...f.c.slice(2))||f.c[0]===f.c[2]&&f.c[1]===f.c[3])throw Error('Invalid wall/door segment.');}
  else if(f.type==='light'){if(!Array.isArray(f.point)||f.point.length!==2||!finite(f.point)||!inside(...f.point))throw Error('Invalid light point.');}
  else if(!Array.isArray(f.rect)||f.rect.length!==4||!finite(f.rect)||f.rect[2]<=0||f.rect[3]<=0||!inside(f.rect[0],f.rect[1])||!inside(f.rect[0]+f.rect[2],f.rect[1]+f.rect[3]))throw Error('Invalid feature footprint.');
  ids.add(f.id);
 }
 return payload;
}
export function absoluteFeature(f,x,y){
 if(!finite([x,y]))throw Error('Native Scene origin unavailable.');
 return {...f,...(f.c?{c:f.c.map((n,i)=>n+(i%2?y:x))}:f.point?{point:[f.point[0]+x,f.point[1]+y]}:{rect:[f.rect[0]+x,f.rect[1]+y,f.rect[2],f.rect[3]]})};
}
export function segmentOverlap(a,b){
 const [x,y,X,Y]=a,[u,v,U,V]=b;
 const cross=(p,q)=> (X-x)*(q-y)-(Y-y)*(p-x);
 if(Math.abs(cross(u,v))>1e-6||Math.abs(cross(U,V))>1e-6)return false;
 const axis=Math.abs(X-x)>=Math.abs(Y-y)?0:1;
 const A=[a[axis],a[axis+2]].sort((i,j)=>i-j),B=[b[axis],b[axis+2]].sort((i,j)=>i-j);
 return Math.min(A[1],B[1])>Math.max(A[0],B[0]);
}
export function mapFeatureIssue(feature,existing){
 if(existing.some(x=>x.id===feature.id))return 'This draft feature is already installed.';
 if(feature.c&&existing.some(x=>Array.isArray(x.c)&&segmentOverlap(feature.c,x.c)))return 'Overlap with an existing wall or door; review native geometry first.';
 return '';
}
function verified(scene,level,draft){
 const receipt=scene.getFlag('crichtonis','cometStagingReadiness');
 if(!stagingMapReady(scene,receipt,level))throw Error('Confirm current map and level before installing features.');
 const data=JSON.parse(mapReceiptFor(scene,receipt,level).fingerprint);
 if(data.background!==draft.path||data.width!==draft.width||data.height!==draft.height)throw Error('Installed map does not match the reviewed schematic.');
 return sceneMapFingerprint(scene,level);
}
function nativeLevels(scene,type,level){
 if(!level||Array.from(scene.levels??[]).length<=1)return {};
 // Never place cross-level geometry if the installed native document cannot
 // record level membership. Native controls remain available in that case.
 const field=CONFIG[type]?.documentClass?.schema?.fields?.levels;
 if(!field)throw Error('Native '+type+' level placement needs manual review for this multi-level scene.');
 return {levels:[level]};
}
export async function mapFeatureDialog(scene){
 if(!activeWM())throw Error('Active WasteMaster only.');
 const level=canvas.level?.id??scene.initialLevel??'',draft=scene.getFlag('crichtonis','cometMapDraft'),payload=validateFeatures(draft,scene.getFlag('crichtonis','cometMapFeatures'));
 const expected=verified(scene,level,draft);
 const local=payload.features.map(f=>absoluteFeature(f,scene.dimensions?.sceneX,scene.dimensions?.sceneY));
 const choice=await readForm('Reviewed draft map features','<form><p>Choose one feature or all non-overlapping wall suggestions. No doors, lights, regions or cover are automatically placed. The draft is not canonical.</p><label>Feature<select name="id"><option value="walls">All eligible wall segments (excluding doors)</option>'+local.map(f=>'<option value="'+e(f.id)+'">'+e(f.type+' — '+f.label+' — '+(f.c??f.point??f.rect).join(', '))+'</option>').join('')+'</select></label></form>',['id'],'Review');
 if(!choice)return;
 const selected=choice.id==='walls'?local.filter(f=>f.type==='wall'):local.filter(f=>f.id===choice.id);
 if(!selected.length)return ui.notifications.info('No selected draft features.');
 const type=selected[0].type;
 const fields=type==='light'?'<label>Dim radius (scene units)<input type="number" name="dim" min="0"></label><label>Bright radius<input type="number" name="bright" min="0"></label>':type==='cover'?'<label>Confirmed cover HP<input type="number" name="hp" min="1"></label><label>Confirmed Block<input type="number" name="block" min="0"></label>':type==='region'?'<label>Bottom elevation<input type="number" name="bottom"></label><label>Top elevation<input type="number" name="top"></label>':'';
 const v=await readForm('Confirm actual geometry','<form><p>'+e(selected.length)+' '+e(type)+' feature(s), all provisional. Confirm actual source and map positions. Region has no automated behavior; cover requires explicit HP and Block; doors are ordinary closed doors.</p>'+fields+'<label>Source or WM review reason<textarea name="reason"></textarea></label><label><input type="checkbox" name="confirm"> Confirm geometry and values</label></form>',['dim','bright','hp','block','bottom','top','reason','confirm'],'Install');
 if(!v?.confirm||!v.reason?.trim())return;
 const number=k=>{if(v[k]===''||v[k]==null||!Number.isFinite(Number(v[k])))throw Error('Confirm '+k+'.');return Number(v[k])};
 return serialFor('draft-features:'+scene.uuid,async()=>{
  if(!activeWM()||canvas.scene?.uuid!==scene.uuid||String(canvas.level?.id??scene.initialLevel??'')!==String(level)||verified(scene,level,draft)!==expected)throw Error('Scene, map, level or active WasteMaster changed.');
  let existing=Array.from(scene.walls??[]).map(w=>({id:w.getFlag('crichtonis','cometDraftFeature')?.id,c:w.c}));
  for(const coll of ['lights','regions'])for(const d of scene[coll]??[])existing.push({id:d.getFlag('crichtonis','cometDraftFeature')?.id});
  for(const cv of CometCoverService.list(scene))existing.push({id:cv.draftFeature?.id});
  const pending=[];
  for(const f of selected){const issue=mapFeatureIssue(f,existing);if(issue){if(selected.length===1)throw Error(issue);continue;}pending.push(f);existing.push(f);}
  if(!pending.length)return ui.notifications.info('No non-overlapping new features.');
  const stamp=f=>({id:f.id,draftId:draft.id,sha256:draft.sha256,level,reason:v.reason,by:game.user.id,at:Date.now()});
  let created=[];
  if(['wall','door'].includes(type))created=await scene.createEmbeddedDocuments('Wall',pending.map(f=>({c:f.c,...nativeLevels(scene,'Wall',level),...(type==='door'?{door:1,ds:0}:{}),flags:{crichtonis:{cometDraftFeature:stamp(f)}}})));
  else {const f=pending[0],flags={crichtonis:{cometDraftFeature:stamp(f)}};
   if(type==='light'){const dim=number('dim'),bright=number('bright');if(dim<0||bright<0||bright>dim||dim===0)throw Error('Confirm positive dim radius and valid bright radius.');created=await scene.createEmbeddedDocuments('AmbientLight',[{x:f.point[0],y:f.point[1],...nativeLevels(scene,'AmbientLight',level),config:{dim,bright},flags}]);}
   if(type==='region'){const bottom=number('bottom'),top=number('top');if(bottom>top)throw Error('Invalid elevations.');const [x,y,w,h]=f.rect;created=await scene.createEmbeddedDocuments('Region',[{name:'Hazard area',shapes:[{type:'polygon',hole:false,points:[x,y,x+w,y,x+w,y+h,x,y+h]}],behaviors:[],elevation:{bottom,top},hidden:true,...nativeLevels(scene,'Region',level),flags}]);}
   if(type==='cover'){const hp=number('hp'),block=number('block');if(!Number.isInteger(hp)||hp<1||!Number.isInteger(block)||block<0)throw Error('Confirm whole-number HP and Block.');const [x,y,width,height]=f.rect;created=[await CometCoverService.create(scene,{name:f.label,hp,maxHP:hp,block,x,y,width,height,level,mode:'partial',draftFeature:stamp(f)})];}
  }
  if(created?.length!==pending.length)throw Error('Some features were not created. Inspect actual geometry before retrying; duplicate markers prevent replay.');
  ui.notifications.info('Installed '+created.length+' reviewed draft feature(s). Inspect native geometry.');
 });
}
