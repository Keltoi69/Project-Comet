// Staging approval is a durable transaction receipt, not a claim of atomic
// writes across two different Foundry document collections.
import {sceneMapFingerprint,stagingMapReady} from './comet-map-draft.mjs';
const key='cometStagingReadiness';
export async function configureMap(scene,requested,{authorize,userId,expectedFingerprint}={}){
 const level=requested.level;
 const before=sceneMapFingerprint(scene,level);
 if(!before||before!==expectedFingerprint)throw Error('Scene changed during confirmation; reopen map preparation.');
 if(!authorize?.())throw Error('Active WasteMaster only.');
 const previous=JSON.parse(before);
 const desired={...previous,background:requested.map||previous.background,width:requested.width,height:requested.height,gridSize:requested.gridSize,distance:requested.distance,units:'ft'};
 if(![desired.width,desired.height,desired.gridSize,desired.distance].every(n=>Number.isFinite(n)&&n>0))throw Error('Invalid requested tactical scale.');
 const stored=scene.getFlag('crichtonis',key)??{};
 const byLevel={...(stored.byLevel??{})};
 if(stored.level&&!Object.hasOwn(byLevel,stored.level)){const {byLevel:_ignore,...legacy}=stored;byLevel[stored.level]=legacy;}
 const receipt={state:'prepared',mapConfirmed:false,scaleConfirmed:false,level,before:previous,requested:desired,by:userId,at:Date.now()};
 // Write the fail-closed receipt before changing any geometry.
 const save=async r=>scene.setFlag('crichtonis',key,{...r,byLevel:{...byLevel,[level]:r}});
 await save(receipt);
 try{
  if(!authorize()||sceneMapFingerprint(scene,level)!==before)throw Error('Scene or WasteMaster changed during preparation.');
  if(desired.background!==previous.background)await scene.updateEmbeddedDocuments('Level',[{_id:level,'background.src':desired.background}]);
  const intermediate=JSON.stringify({...previous,background:desired.background});
  if(!authorize()||sceneMapFingerprint(scene,level)!==intermediate)throw Error('Background or scene changed during preparation.');
  await scene.update({width:desired.width,height:desired.height,'grid.size':desired.gridSize,'grid.distance':desired.distance,'grid.units':'ft'});
  const fingerprint=sceneMapFingerprint(scene,level);
  if(!authorize()||fingerprint!==JSON.stringify(desired))throw Error('Native scene differs from confirmed configuration.');
  const committed={...receipt,state:'committed',mapConfirmed:true,scaleConfirmed:true,map:requested.map||'WM-confirmed existing/schematic',fingerprint};
  await save(committed);
  if(!stagingMapReady(scene,scene.getFlag('crichtonis',key),level))throw Error('Staging receipt did not persist or scene changed.');
  return committed;
 }catch(error){
  // Do not overwrite third-party scene changes with an unsafe auto-rollback.
  // The prepared receipt already blocks placement and contains the old values.
  try{if(authorize())await save({...receipt,state:'needs-reconciliation',error:String(error?.message??error),observed:sceneMapFingerprint(scene,level)});}catch(markError){console.error('Crichtonis | Map receipt recovery required',markError);}
  throw new Error('Map preparation incomplete; placement blocked. Review scene and the saved previous/requested values, then reconfirm.',{cause:error});
 }
}
