// Explicit playtest mechanics; never derive a numeric effect from descriptive text.
const slug=s=>String(s??'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').replace('phosphorus','phosphorous');
export const SPECIAL_MANIFESTATIONS=Object.freeze({'aero-manipulation':'helium',cryomancy:'tellurium',electrokinesis:'silicon',ferrokinesis:'antimony','geokinetic-powers':'quartz',hydrokinesis:'oxygen',pyrokinetics:'phosphorous'});
export const ELEMENTS=Object.freeze(['antimony','argon','arsenic','astatine','boron','bromine','chlorine','fluorine','helium','iodine','neon','nitrogen','oxygen','phosphorous','polonium','quartz','selenium','silicon','sulfur','tellurium']);
export function affinityIdentity(item){
 const a=item?.system?.affinity??{},element=slug(a.element||a.gemType),base=slug(String(a.baseName??'').replace(/\s+-\s+(?:offensive|defensive)$/i,'')),m=slug(a.manifestation)|| (Object.hasOwn(SPECIAL_MANIFESTATIONS,base)?base:'standard');
 if(!ELEMENTS.includes(element)||m!=='standard'&&SPECIAL_MANIFESTATIONS[m]!==element)return '';
 return 'v35.toiler.'+element+'.'+m;
}
// Immaturity is NPC-only. An existing bad PC record remains correctable by advancing it.
export function isImmatureAffinity(item){
 const a=item?.system?.affinity;
 return item?.type==='toilerAffinity'&&a?.parentRecord===true&&Number(a.currentTier)===0;
}
export function immatureAffinityIssue(actor,item){
 return isImmatureAffinity(item)&&actor&&actor.type!=='npc'?'Immature Toiler affinities are restricted to NPCs; player characters begin at Small Tier 1.':'';
}
export function dayLedger(a,day){
 const prior=String(a?.lastResetDay??''),spent=Number(a?.usesSpent??0);
 if(!/^AS-day:-?\d+$/.test(day)||!Number.isSafeInteger(spent)||spent<0||prior&&!/^AS-day:-?\d+$/.test(prior))throw Error('Invalid affinity day ledger.');
 // First migration preserves historical expenditure. Backdating never restores uses.
 if(!prior)return {lastResetDay:day,usesSpent:spent};
 if(Number(day.slice(7))>Number(prior.slice(7)))return {lastResetDay:day,usesSpent:0};
 return {lastResetDay:prior,usesSpent:spent};
}
export function exactDamageProfile(item){
 const s=item?.system??{},tier=Number(item?.type==='toilerAffinity'?s.affinity?.currentTier:s.progression?.currentTier||s.tier);
 if(![1,2,3].includes(tier))return null;
 const f=affinityIdentity(item),m=f.split('.').at(-1),element=f.split('.')[2];
 let table=null,type='',limit=1;
 if(item?.type==='psypower'&&/^Pyrokinesis \(Tier [123]\)$/.test(item.name)&&Number(item.name.match(/([123])\)$/)[1])===tier){table=[1,2,3];type='burn';}
 if(item?.type==='toilerAffinity'&&s.affinity?.parentRecord===true){
  const values={cryomancy:[[1,2,3],'cold'],electrokinesis:[[1,2,3],'electrical'],hydrokinesis:[[1,2,3],'impact'],pyrokinetics:[[1,2,3],'burn'],'aero-manipulation':[[0,1,2],'impact'],ferrokinesis:[[0,2,3],'physical'],'geokinetic-powers':[[0,2,3],'physical']};
  if(values[m])[table,type]=values[m];
  if(m==='standard'&&element==='phosphorous'){table=[0,0,3];type='burn';}
  if(tier===3&&m==='electrokinesis')limit=3;
 }
 if(!table?.[tier-1])return null;
 return {max:table[tier-1],type,limit};
}
export function validateDamageEntries(profile,entries){
 return !!profile&&Array.isArray(entries)&&entries.length>0&&entries.length<=profile.limit&&new Set(entries.map(x=>x.uuid)).size===entries.length&&entries.every(x=>typeof x.uuid==='string'&&x.uuid.length>0&&typeof x.limb==='string'&&x.limb&&Number.isSafeInteger(x.damage)&&x.damage>=0&&x.damage<=profile.max);
}
export function draftCode(item){const code=item?.flags?.crichtonis?.v35UpgradeDraft;return /^AU-V35-0[1-7]$/.test(code??'')?code:null;}
export function isInstalledDraft(item,code){return item?.type==='augmentation'&&item.system?.installed===true&&item.system?.active!==false&&draftCode(item)===code;}
export function availableExplicitSuccessors(item,docs,next,normalMatch){
 const ids=item?.system?.progression?.successorIds??[];
 return docs.filter(d=>Number(d.system?.progression?.currentTier??d.system?.tier)===next&&(normalMatch(d)||ids.includes(d.id)));
}

const sourceActive=i=>!!i&&i.system?.active!==false&&i.system?.disabled!==true&&i.system?.creationPendingApproval!==true&&!['pending','rejected'].includes(String(i.system?.approvalStatus??i.flags?.crichtonis?.approvalStatus??'').toLowerCase());
export function mindShieldingBonus(items,effects,attribute,tags){
 if(!['mind','resistance'].includes(attribute)||!(tags??[]).includes('v35-mental-intrusion'))return 0;
 const active=new Set(Array.from(effects??[]).filter(e=>e.disabled!==true&&e.flags?.crichtonis?.concentration===true).map(e=>e.flags.crichtonis.itemId));
 return Math.max(0,...Array.from(items??[]).filter(i=>i.type==='psypower'&&i.system?.progression?.familyKey==='mind_shielding'&&sourceActive(i)&&active.has(i.id)).map(i=>Math.max(0,Math.min(3,Number(i.system.progression.currentTier)||0))));
}
export function heartTier(item){return item?.type==='augmentation'&&item.system?.installed===true&&item.system?.progression?.familyKey==='v35.augmentation.heart'&&sourceActive(item)?Number(item.system.progression.currentTier):0;}
export function surgeBonus(items,state,combat,attribute,tags){
 if(!state||!combat?.started||state.combat!==combat.id||state.round!==combat.round||!['power','resistance'].includes(attribute)||!(tags??[]).includes('v35-heart-physical'))return 0;
 return Array.from(items??[]).some(i=>i.id===state.item&&heartTier(i)>=2)?1:0;
}
export function heartRescueEligible({combat,spent,items,limb,prior,hp}){return !!combat?.started&&!!combat.id&&spent!==combat.id&&limb==='torso'&&Number(prior)>0&&Number(hp)===0&&Array.from(items??[]).some(i=>heartTier(i)===3);}
