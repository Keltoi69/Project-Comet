// Provisional map contract: no source geometry, scale or profile is inferred as canon.
const finitePositive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const idPattern=/^[a-zA-Z0-9]{16}$/;
const pathPattern=/^modules\/(crichtonis-(?:lights-in-the-deep|pit-of-perdition))\/assets\/maps\/([a-zA-Z0-9]{16})\.webp$/;
export function validateMapDraft(draft){
 const path=typeof draft?.path==='string'&&draft.path.match(pathPattern);
 if(draft?.version!==1||!idPattern.test(draft?.id??'')||!path||path[2]!==draft.id)throw Error('Invalid provisional map identity or path.');
 if(![draft.width,draft.height,draft.gridSize,draft.distance].every(finitePositive)||![draft.width,draft.height,draft.gridSize].every(Number.isInteger)||draft.gridSize>Math.min(draft.width,draft.height))throw Error('Invalid provisional map dimensions or scale.');
 if(!draft.sourceAnchor?.trim()||!Array.isArray(draft.sourceRefs)||!draft.sourceRefs.length||draft.sourceRefs.some(x=>typeof x!=='string'||!x.startsWith('Compendium.'+path[1]+'.'))||typeof draft.notes!=='string'||!draft.notes.trim())throw Error('Map draft requires source references and review notes.');
 if(!/^[a-f0-9]{64}$/.test(draft.sha256??'')||!Array.isArray(draft.walls)||draft.walls.length>500)throw Error('Invalid draft checksum or wall list.');
 for(const w of draft.walls){
  if(!Array.isArray(w.c)||w.c.length!==4||!w.c.every(Number.isFinite)||w.c.some((v,i)=>v<0||v>(i%2?draft.height:draft.width))||w.c[0]===w.c[2]&&w.c[1]===w.c[3])throw Error('Invalid provisional wall coordinates.');
 }
 return draft;
}
export function sceneMapFingerprint(scene,levelId=''){
 const levels=Array.from(scene.levels??[]);
 const levelIdActual=levelId||scene.initialLevel||levels[0]?.id||'';
 const level=levels.find(l=>l.id===levelIdActual);
 if(levelIdActual&&!level)return null;
 const data={level:levelIdActual,background:String(level?.background?.src??level?._source?.background?.src??''),width:Number(scene.width),height:Number(scene.height),gridSize:Number(scene.grid?.size),distance:Number(scene.grid?.distance),units:String(scene.grid?.units??''),type:Number(scene.grid?.type??0),padding:Number(scene.padding??0)};
 if(![data.width,data.height,data.gridSize,data.distance].every(finitePositive)||!Number.isFinite(data.type)||!Number.isFinite(data.padding))return null;
 return JSON.stringify(data);
}
// Legacy scalar receipts remain readable. A prepared transaction blocks use
// across the Scene until it is reconciled; successful per-level receipts are retained.
export function mapReceiptFor(scene,receipt,requestedLevel=''){
 if(!receipt||receipt.state==='prepared'||receipt.state==='needs-reconciliation')return null;
 const level=requestedLevel||scene.initialLevel||receipt.level||Array.from(scene.levels??[])[0]?.id||'';
 if(receipt.byLevel&&Object.hasOwn(receipt.byLevel,level))return receipt.byLevel[level];
 return receipt.level===level?receipt:null;
}
export function stagingMapReady(scene,receipt,requestedLevel=''){
 const r=mapReceiptFor(scene,receipt,requestedLevel);
 if(!r||r.state&&r.state!=='committed'||!r.mapConfirmed||!r.scaleConfirmed||!r.fingerprint)return false;
 return r.fingerprint===sceneMapFingerprint(scene,r.level);
}
export function draftWalls(draft,scene,receipt,requestedLevel=''){
 validateMapDraft(draft);
 if(!stagingMapReady(scene,receipt,requestedLevel))throw Error('Reconfirm map and scale before using wall draft.');
 receipt=mapReceiptFor(scene,receipt,requestedLevel);
 const actual=JSON.parse(receipt.fingerprint);
 if(actual.background!==draft.path||actual.width!==draft.width||actual.height!==draft.height)throw Error('Wall draft does not match the installed map and pixel dimensions.');
 const x=Number(scene.dimensions?.sceneX),y=Number(scene.dimensions?.sceneY);
 if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Native scene origin is not available.');
 return draft.walls.map(w=>({c:w.c.map((v,i)=>v+(i%2?y:x))}));
}

// Foundry token x/y are the top-left pixel positions; width/height are grid units.
export function stagedFootprintIssue(rect,token,gridSize){
 if(!rect||![rect.x,rect.y,rect.width,rect.height,token?.x,token?.y,token?.width,token?.height,gridSize].every(Number.isFinite)||![rect.width,rect.height,token.width,token.height,gridSize].every(finitePositive))return 'Confirm scene bounds and token footprint.';
 const right=token.x+token.width*gridSize,bottom=token.y+token.height*gridSize;
 return token.x<rect.x||token.y<rect.y||right>rect.x+rect.width||bottom>rect.y+rect.height?'A proposed token footprint extends beyond the playable scene bounds. Adjust token placement.':'';
}
