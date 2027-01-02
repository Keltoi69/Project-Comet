// Explicit, source-referenced numerical review. No default/invented stats are approved.
// Use raw base profile values rather than derived bonuses, wounds or current HP.
export const PROFILE_ATTRIBUTES=['mind','precision','tact','power','resistance'];
export const PROFILE_LOCATIONS=['head','torso','leftArm','rightArm','leftLeg','rightLeg','leftHand','rightHand','leftFoot','rightFoot'];
const integer=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const underlying=a=>a?._source?.system??a?.system??{};
const flags=a=>a?.flags?.crichtonis??{};
export const requiresProfileReview=a=>!!(flags(a).cometNeedsWMProfile||flags(a).cometNarrativeOnly||flags(a).cometUnverifiedAnatomy||flags(a).cometUnverifiedSpeed||flags(a).cometProfileRequired||flags(a).cometWMProfileReview);
export function profileSnapshot(a,locations){
 const s=underlying(a);
 const selected=PROFILE_LOCATIONS.filter(k=>locations?.includes(k));
 const attrs=PROFILE_ATTRIBUTES.map(k=>[k,s.attributes?.[k]]);
 const limbs=selected.map(k=>[k,s.limbs?.[k]?.max]);
 const skills=Array.from(s.skills??[]).map(x=>[String(x.name??''),String(x.attribute??''),x.rank,x.confirmed!==false]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 const speed=s.movement?.speed;
 if(!selected.includes('torso')||selected.length!==locations?.length||!attrs.every(([,v])=>integer(v))||!integer(speed)||!limbs.every(([,v])=>integer(v)&&v>0))throw Error('Review all five base attributes, speed and a positive torso/selected hit-location maximum.');
 for(const [k] of limbs){const hp=s.limbs?.[k]?.hp;if(!integer(hp)||hp>s.limbs[k].max)throw Error('Invalid current HP for '+k+'.');}
 if(!skills.every(([name,attribute,rank,confirmed])=>name.trim()&&PROFILE_ATTRIBUTES.includes(attribute)&&integer(rank)&&rank<=3&&confirmed))throw Error('Resolve invalid or unconfirmed skills before profile approval.');
 return {attributes:Object.fromEntries(attrs),speed,limbs:Object.fromEntries(limbs),skills};
}
export function explicitProfileReview(actor,input,{userId,now=Date.now()}={}){
 if(actor?.type!=='npc'||!requiresProfileReview(actor)||!userId)throw Error('Choose an NPC requiring numerical profile review.');
 if(!input.note?.trim()||!input.anatomy?.trim()||!input.actions?.trim()||!input.equipment?.trim()||!input.confirm)throw Error('Provide source, anatomy, action and equipment review notes and explicit confirmation.');
 // Blank input is never a zero. A dash signifies an unsupported location.
 const read=(v,label)=>{if(typeof v!=='string'||!/^\d+$/.test(v.trim())||!integer(Number(v)))throw Error('Enter the reviewed whole-number value for '+label+'.');return Number(v)};
 const locations=PROFILE_LOCATIONS.filter(k=>String(input['hp_'+k]??'').trim()!=='-');
 const profile=profileSnapshot(actor,locations);
 for(const k of PROFILE_ATTRIBUTES)if(read(input[k],k)!==profile.attributes[k])throw Error('Entered '+k+' does not match stored base attribute. Edit the Actor first.');
 if(read(input.speed,'speed')!==profile.speed)throw Error('Entered speed differs from stored base speed.');
 for(const k of locations)if(read(input['hp_'+k],k+' max HP')!==profile.limbs[k])throw Error('Entered '+k+' maximum differs from stored profile.');
 const labels=Object.fromEntries(locations.filter(k=>typeof input['label_'+k]==='string'&&input['label_'+k].trim()).map(k=>[k,input['label_'+k].trim()]));
 if(Object.values(labels).some(v=>v.length>60)||new Set(Object.values(labels).map(v=>v.toLowerCase())).size!==Object.values(labels).length)throw Error('Use distinct location labels of at most 60 characters.');
 return {version:1,locationLabels:labels,source:flags(actor).cometSourceAnchor??flags(actor).cometAdventureSource??underlying(actor).sourcePageRef??'',note:input.note.trim(),anatomy:input.anatomy.trim(),actions:input.actions.trim(),equipment:input.equipment.trim(),by:userId,at:now,locations,profile};
}
const stable=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export function npcProfileIssue(actor,limb=null){
 if(!requiresProfileReview(actor))return '';
 const f=flags(actor),r=f.cometWMProfileReview;
 if(f.cometNeedsWMProfile||r?.version!==1||!r.by||!r.note||!r.anatomy||!r.actions||!r.equipment||!r.profile||!Array.isArray(r.locations))return 'This NPC has no complete approved numerical profile; WasteMaster review is required.';
 try{if(stable(profileSnapshot(actor,r.locations))!==stable(r.profile))return 'The reviewed base profile changed. WasteMaster must reconfirm its numerical profile.';}
 catch(error){return error.message;}
 if(limb&&!r.locations.includes(limb))return 'That location is outside the reviewed anatomy. Choose a reviewed hit location or adjudicate manually.';
 return '';
}

// A nonhuman anatomy may name existing independent HP tracks. No invented
// extra limbs, thresholds, armor positions or mechanical lanes are created.
export function reviewedLocationOptions(actor,definitions){
 const r=flags(actor).cometWMProfileReview;
 if(!requiresProfileReview(actor)||npcProfileIssue(actor))return definitions;
 return definitions.filter(d=>r.locations.includes(d.id)).map(d=>({...d,label:r.locationLabels?.[d.id]||d.label}));
}

// Prepare an atomic edit + review for the actual actor. The WM enters every
// reviewed number, including current HP; no blank, inferred/default, or
// source-only rank is silently made a valid profile.
export function prepareProfileEdit(actor,input,{userId,now=Date.now(),skillRows=[]}={}){
 const raw=underlying(actor),num=(v,label)=>{if(typeof v!=='string'||!/^\d+$/.test(v.trim())||!integer(Number(v)))throw Error('Enter a reviewed whole-number '+label+'.');return Number(v)};
 const system=structuredClone(raw),patch={};
 system.attributes={...system.attributes};
 for(const k of PROFILE_ATTRIBUTES){const n=num(input[k],k);system.attributes[k]=n;patch['system.attributes.'+k]=n;}
 system.movement={...system.movement,speed:num(input.speed,'speed')};patch['system.movement.speed']=system.movement.speed;
 system.limbs={...system.limbs};
 for(const k of PROFILE_LOCATIONS){
  if(String(input['hp_'+k]??'').trim()==='-')continue;
  const mx=num(input['hp_'+k],k+' maximum HP'),hp=num(input['current_'+k],k+' current HP');
  if(!mx||hp>mx)throw Error('Invalid '+k+' HP values.');
  const wounded=hp*2<mx;
  system.limbs[k]={...system.limbs[k],hp,max:mx,wounded};patch['system.limbs.'+k+'.max']=mx;patch['system.limbs.'+k+'.hp']=hp;patch['system.limbs.'+k+'.wounded']=wounded;
 }
 system.skills=skillRows.map((s,i)=>{const rank=num(input['rank_'+i],s.name+' skill rank');if(rank>3||!PROFILE_ATTRIBUTES.includes(input['attr_'+i]))throw Error('Invalid skill rank or attribute.');return {name:s.name,attribute:input['attr_'+i],rank,confirmed:true}});
 system.skills.push(...parseAdditionalReviewSkills(input.additionalSkills,system.skills));
 patch['system.skills']=system.skills;
 const proposed={type:actor.type,flags:actor.flags,system};
 const receipt=explicitProfileReview(proposed,input,{userId,now});
 return {patch,receipt};
}

// Additional source/WM-reviewed skills can be entered for narrative cast whose
// manuscript has no ranks. Never invent numbers or replace the existing rows.
export function parseAdditionalReviewSkills(text,existing=[]){
 const seen=new Set(existing.map(s=>String(s.name??'').trim().toLowerCase()));
 const rows=[];
 for(const line of String(text??'').split(/\r?\n/).filter(x=>x.trim())){
  if(rows.length>=40)throw Error('At most 40 additional skills per review.');
  const parts=line.split('|').map(x=>x.trim());
  const [name,attribute,rank]=parts;
  if(parts.length!==3||!name||name.length>80||/[<>\u0000-\u001f]/.test(name)||!PROFILE_ATTRIBUTES.includes(attribute)||! /^[0-3]$/.test(rank??''))throw Error('Additional skills must use Name | attribute | rank (0–3).');
  const key=name.toLowerCase();if(seen.has(key))throw Error('Duplicate reviewed skill: '+name);seen.add(key);
  rows.push({name,attribute,rank:Number(rank),confirmed:true});
 }
 return rows;
}


// Read-only roster: linked tokens collapse to the world Actor; independent
// synthetic tokens retain their own UUID and their own numerical review.
export function profileReviewRoster(worldActors,tokenActors=[]){
 const collected=new Map();
 for(const a of [...Array.from(worldActors??[]),...Array.from(tokenActors??[])]){
  if(a?.type!=='npc'||a.pack||!requiresProfileReview(a))continue;
  const key=a.isToken?a.token?.uuid:a.uuid;
  if(!key||collected.has(key))continue;
  const issue=npcProfileIssue(a),f=flags(a),proposal=f.cometOptionalNPCProfile;
  const status=issue?(f.cometWMProfileReview?'reconfirm':'pending'):'reviewed';
  collected.set(key,{key,actor:a,name:String(a.name??''),status,issue,source:f.cometSourceAnchor??f.cometAdventureSource??underlying(a).sourcePageRef??'',noncombatOnly:proposal?.noncombatOnly===true});
 }
 const rank={pending:0,reconfirm:1,reviewed:2};
 return [...collected.values()].sort((a,b)=>rank[a.status]-rank[b.status]||a.name.localeCompare(b.name)||a.key.localeCompare(b.key));
}
