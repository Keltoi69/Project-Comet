import {inventoryItemTotalWeight} from './movement-service.mjs';
export function parentContainer(actor,item){
 const rows=Array.from(actor.items??[]),id=String(item?.system?.containerId??'').trim();
 if(id)return rows.find(x=>x.id===id)??null;
 const name=String(item?.system?.container??'').trim().toLowerCase();
 if(!name||name==='unsorted')return null;
 const matches=rows.filter(x=>x.id!==item.id&&x.name?.trim().toLowerCase()===name&&(['container','mount','vehicle'].includes(x.type)||String(x.system?.maxWeight??'').trim()));
 return matches.length===1?matches[0]:null;
}
export function descendants(actor,container,excluded=new Set(),seen=new Set()){
 if(seen.has(container.id))throw Error('Existing circular container relationship; WM must repair it.');
 const next=new Set([...seen,container.id]);const rows=[];
 for(const i of actor.items??[]){
  if(excluded.has(i.id)||parentContainer(actor,i)?.id!==container.id)continue;
  rows.push(i,...descendants(actor,i,excluded,next));
 }
 return rows;
}
export function storageAssignment(actor,item,target){
 if(!target)return {ok:true};
 if(target.system?.controlledAsset?.actorUuid||target.getFlag?.('crichtonis','controlledActorUuid'))return {ok:false,reason:'Open the linked asset inventory and transfer the actual stock; do not create mirrored cargo.'};
 const raw=String(target.system?.maxWeight??'').trim(),cap=raw===''?null:Number(raw.match(/^\d+(?:\.\d+)?(?=\s*(?:lb|lbs|wt)?$)/i)?.[0]);
 try{
  const children=item?.id?descendants(actor,item):[];
  if(item?.id===target.id||children.some(i=>i.id===target.id))throw Error('A container cannot be stored within itself or its descendants.');
  const incoming=inventoryItemTotalWeight(item,actor)+children.reduce((n,i)=>n+inventoryItemTotalWeight(i,actor),0);
  let node=target;const seen=new Set();
  while(node){
   if(seen.has(node.id))throw Error('Existing circular container relationship; WM must repair it.');
   seen.add(node.id);
   const val=String(node.system?.maxWeight??'').trim();
   const limit=val===''?null:Number(val.match(/^\d+(?:\.\d+)?(?=\s*(?:lb|lbs|wt)?$)/i)?.[0]);
   if(val!==''&&!Number.isFinite(limit))throw Error('Confirm the capacity and unit for '+node.name+'.');
   if(limit!==null){
    const old=descendants(actor,node,new Set(item?.id?[item.id]:[])).reduce((n,i)=>n+inventoryItemTotalWeight(i,actor),0);
    if(old+incoming>limit+1e-7)throw Error(node.name+' capacity would be exceeded.');
   }
   node=parentContainer(actor,node);
  }
  return {ok:true,unknown:cap===null};
 }catch(err){return {ok:false,reason:err.message}}
}
