// Exact source identity plus independently eligible portrait and token paths. No
// name or visual similarity matching and no mechanical field changes.
const root='systems/crichtonis/assets/icons/defaults';
const ownPacks=new Set([
 'crichtonis.crichtonis-adversaries','crichtonis.crichtonis-wm-adversary-templates','crichtonis.crichtonis-companion-creatures',
 'crichtonis-lights-in-the-deep.adventure-actors','crichtonis-pit-of-perdition.adventure-actors'
]);
export const ARTWORK_PACKS=Object.freeze([...ownPacks]);
const genericByType={
 npc:new Set([root+'/npcs/npc.svg',root+'/item-generic.svg','icons/svg/mystery-man.svg']),
 companion:new Set([root+'/creatures/creature.svg',root+'/item-generic.svg','icons/svg/mystery-man.svg']),
 vehicle:new Set([root+'/items/gear/vehicle.svg',root+'/item-generic.svg','icons/svg/mystery-man.svg'])
};
export function canonicalArtworkSource(value){
 const match=String(value??'').match(/^Compendium\.([^.]+\.[^.]+)\.(?:Actor\.)?([A-Za-z0-9]{16})$/);
 return match&&ownPacks.has(match[1])?'Compendium.'+match[1]+'.Actor.'+match[2]:'';
}
export function actorArtworkSource(actor){
 const ids=[actor?.flags?.crichtonis?.cometAdventureSource,actor?._stats?.compendiumSource,actor?._stats?.duplicateSource,actor?.flags?.core?.sourceId].filter(Boolean);
 // A conflicting external compendium source is not an eligible identity.
 if(ids.some(id=>String(id).startsWith('Compendium.')&&!canonicalArtworkSource(id)))return '';
 const sources=ids.map(canonicalArtworkSource);
 // Reject contradictory source IDs instead of picking one. A non-compendium
 // duplicateSource (Actor.uuid) is not an art source.
 const exact=[...new Set(sources.filter(Boolean))];
 return exact.length===1?exact[0]:'';
}
export function validActorArtworkPath(value){
 return /^(systems\/crichtonis|modules\/crichtonis-(lights-in-the-deep|pit-of-perdition))\/assets\/portraits\/[a-z0-9-]+\.webp$/.test(String(value??''));
}
export function artworkSourceRecord(doc){
 const source=canonicalArtworkSource(doc?.uuid),m=doc?.flags?.crichtonis?.cometPortraitArtwork;
 if(!source||!genericByType[doc?.type]||m?.kind!=='generated-playtest-placeholder'||!validActorArtworkPath(m.portrait)||!validActorArtworkPath(m.token)||doc.img!==m.portrait||doc.prototypeToken?.texture?.src!==m.token)return null;
 return {source,type:doc.type,name:doc.name,portrait:m.portrait,token:m.token,previousPortrait:validActorArtworkPath(m.previousPortrait)?m.previousPortrait:'',previousToken:validActorArtworkPath(m.previousToken)?m.previousToken:''};
}
function eligible(type,value,prior,allowEarlier){
 return genericByType[type]?.has(value)||((value==null||value==='')&&!!genericByType[type])||!!(allowEarlier&&prior&&value===prior);
}
export function planActorArtwork(actor,target,{allowEarlier=false}={}){
 if(!actor||actor.isToken||actor.pack||!genericByType[actor.type]||actor.type!==target?.type||actorArtworkSource(actor)!==target.source||!validActorArtworkPath(target.portrait)||!validActorArtworkPath(target.token))return null;
 const patch={},before={};
 if(actor.img!==target.portrait&&eligible(actor.type,actor.img,target.previousPortrait,allowEarlier)){patch.img=target.portrait;before.img=actor.img??'';}
 const tex=actor.prototypeToken?.texture?.src;
 if(tex!==target.token&&eligible(actor.type,tex,target.previousToken,allowEarlier)){patch['prototypeToken.texture.src']=target.token;before['prototypeToken.texture.src']=tex??'';}
 return Object.keys(patch).length?{source:target.source,actorId:actor.id,patch,before}:null;
}
export function planLinkedTokenArtwork(token,actor,target,{allowEarlier=false}={}){
 if(!actor||actor.isToken||actor.pack||!target||!token?.actorLink||token.actorId!==actor.id||actorArtworkSource(actor)!==target.source||actor.type!==target.type||!validActorArtworkPath(target.token))return null;
 const src=token.texture?.src;
 if(src===target.token||!eligible(actor.type,src,target.previousToken,allowEarlier))return null;
 return {tokenId:token.id,actorId:actor.id,source:target.source,before:src??'',patch:{_id:token.id,'texture.src':target.token}};
}
export const sameArtworkProposal=(a,b)=>!!a&&!!b&&JSON.stringify(a)===JSON.stringify(b);
