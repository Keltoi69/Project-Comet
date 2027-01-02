import {isInstalledDraft,mindShieldingBonus,surgeBonus} from './comet-v35-effects.mjs';
// Canon v3.5 explicit corrections. Pure helpers; no inferred grants from descriptive text.
import {itemDenied} from './comet-integrity.mjs';
export const mk2Rail = item => item?.type==='synapsearm'&&String(item.system?.synapsearm?.mkVersion??'').replace(/[^a-z0-9]/gi,'').toUpperCase()==='MK2';
export function railUsage(item){
 const s=item?.system??{},rail=s.synapsearm??{};
 const slots=Number(rail.railSlots??0),components=Array.isArray(rail.installedRailComponents)?rail.installedRailComponents.length:0;
 const gems=Array.isArray(s.embeddedGems)?s.embeddedGems.length:0;
 return {slots:Number.isInteger(slots)&&slots>=0?slots:0,components,gems,used:components+(mk2Rail(item)?gems:0)};
}
export function gemSocketCapacity(item){
 if(item?.type==='toilerAffinity')return 0;
 if(mk2Rail(item)){const r=railUsage(item);return Math.min(1,Math.max(0,r.slots-r.components));}
 const s=item?.system??{};
 if(item?.type==='synapsearm'&&!(s.rareGemIntegration===true||s.synapsearm?.rareGemIntegration===true))return 0;
 return Math.max(0,Number(s.gemSlots??0));
}
export function gemCorruption(gem){
 const s=gem?.system??{};
 if(gem?.type==='gem'&&String(s.gemSize??'').toLowerCase()==='tiny')return s.encapsulated===true?0:0.5;
 return Math.max(0,Number(s.corruption??0));
}
const families=new Set(['static-communion','memory-graft','radiation-sense','bioelectric-command','dreamwalking','probability-flicker']);
export const correctedPsyMax=(item,current,max)=>item?.type==='psypower'&&families.has(item.system?.progression?.familyKey)?3:Math.max(current,max);
export const correctedMutationFamily=item=>item?.type==='mutation'&&item.system?.progression?.familyKey==='psychic_foresight_chain'&&item.name==='Precognition'?'psychic_telepathic_chain':null;
export const correctedMutationMax=(item,current,max)=>correctedMutationFamily(item)?3:Math.max(current,max);
export function v35CheckOutcome(roll,opposed=null){return !!roll?.pass&&(!opposed||roll.successes>opposed.successes);}
export const V35_CONTEXTS=Object.freeze([
 ['v35-mental-intrusion','Resist confirmed psychic or mental intrusion',['mind','resistance']],
 ['v35-heart-physical','Physical exertion during Synthetic Heart surge',['power','resistance']],
 ['v35-climb-balance','Supported climbing, balance or landing',['precision']],
 ['v35-public-affiliation','Identify public affiliations with valid records',['mind']],
 ['v35-dim-sight','Dim-light visual perception',['mind']],
 ['v35-poison-dysentery','Resist poison or dysentery',['resistance']],
 ['v35-radiation-disease','Resist radiation sickness or disease',['resistance']],
 ['v35-grapple-crush','Grapple or crush using synthetic arm',['power']],
 ['v35-cut-pry','Basic cutting or prying using forearm tool',['power','precision']],
 ['v35-fatigue-shock','Resistance against fatigue or shock',['resistance']],
 ['v35-hardwired-hack','Hardwired hacking/programming',['mind']],
 ['v35-unshielded-machine','Override an unshielded machine',['mind']],
 ['v35-slip-restraint','Slip restraints or escape a grapple',['tact']],
 ['v35-sound','Sound-based perception',['mind']],
 ['v35-sight','Sight-based perception or optical precision',['mind','precision']],
 ['v35-agility','Agility, rapid movement or balance',['precision']],
 ['v35-data-feed','Analysis/navigation/diagnostics with valid data feed',['mind']],
 ['v35-interface','Mental analysis or computer interface',['mind']],
 ['v35-toxin-detection','Detect toxins, spoiled supplies or contaminants',['mind']],
 ['v35-metal-grip','Climb or manipulate metal with magnetic hands',['power','precision']],
 ['v35-recall','Complex recall, learning or technical indexing',['mind']],
 ['v35-tells','Detect physiological tells or deception',['mind']],
 ['v35-faction-data','Social interaction with available faction records',['tact']],
 ['v35-climate','Resist environmental heat, cold or climate shock',['resistance']],
 ['v35-vocal-disguise','Vocal disguise or imitation',['tact']],
 ['v35-matching-camouflage','Stealth with matching camouflage environment',['precision']],
 ['v35-linked-ranged','Registered/calibrated ranged weapon',['precision']],
 ['v35-bonded-synapsearm','Bonded Synapsearm handling or attack',['precision']]
]);
const tierOf=i=>Number(i.system?.progression?.currentTier??i.system?.tier??0);
export function v35CheckModifiers(items,attribute,tags=[],{effects=[],surge=null,combat=null}={}){
 const t=new Set(tags), families=new Map();let coins=0,autoSuccesses=0;const notes=[];
 for(const i of items??[]){
  if(itemDenied(i))continue;
  if(i.type==='mutation'&&i.name==='Slimed'&&attribute==='tact'&&t.has('v35-slip-restraint')){families.set('slimed',{tier:1,coins:1,auto:0,name:i.name});continue;}
  if(i.type!=='augmentation'||i.system?.installed!==true)continue;
  const fam=i.system?.progression?.familyKey,tier=tierOf(i);
  if(isInstalledDraft(i,'AU-V35-01')&&attribute==='precision'&&(t.has('v35-agility')||t.has('v35-climb-balance')))families.set('hull',{tier:3,coins:-1,auto:0,name:i.name});
  if(isInstalledDraft(i,'AU-V35-05')&&attribute==='precision'&&(t.has('v35-agility')||t.has('v35-climb-balance')))families.set('mobility-rig',{tier:3,coins:1,auto:0,name:i.name});
  // Exact pre-existing Chapter 3 packages. Match stable family key AND installed state.
  const legacy={
   'augmentations.augmented_reality_implant':['mind','v35-data-feed','ocular-data'],
   'augmentations.bionic_ear':['mind','v35-sound','auditory'],
   'augmentations.blood_filter_implant':['resistance','v35-poison-dysentery','filter'],
   'augmentations.brain_implant':['mind','v35-interface','brain'],
   'augmentations.chemoreceptors':['mind','v35-toxin-detection','chemoreception'],
   'augmentations.cybernetic_eye':[['mind','precision'],['v35-sight','v35-dim-sight'],'eyes'],
   'augmentations.magnetic_grip_hands':[['power','precision'],'v35-metal-grip','magnet'],
   'augmentations.memory_enhancement_chip':['mind','v35-recall','memory'],
   'augmentations.neural_lie_detector':['mind','v35-tells','detector'],
   'augmentations.neural_link':['mind',['v35-interface','v35-hardwired-hack'],'jack'],
   'augmentations.reactive_joints':['precision',['v35-agility','dodge'],'joints'],
   'augmentations.social_network_enhancer':['tact','v35-faction-data','social'],
   'augmentations.thermal_regulator':['resistance','v35-climate','climate'],
   'augmentations.voice_mimicry_module':['tact','v35-vocal-disguise','voice'],
   'augmentations.cerebral_implant':['mind',['v35-recall','v35-interface'],'brain'],
   'augmentations.subdermal_camouflage':['precision','v35-matching-camouflage','camouflage'],
   'augmentations.biometric_weapon_link':['precision','v35-linked-ranged','weapon-link'],
   'augmentations.synapsearm':['precision','v35-bonded-synapsearm','weapon-link']
  }[fam];
  if(legacy){
   const [attrs,contexts,key]=legacy;
   if([attrs].flat().includes(attribute)&&[contexts].flat().some(tag=>t.has(tag))){
    const prior=families.get(key);
    if(!prior||prior.tier<1)families.set(key,{tier:1,coins:1,auto:0,name:i.name});
   }continue;
  }
  if(!String(fam??'').startsWith('v35.augmentation.')||tier<1||tier>3)continue;
  const base=fam.split('.').at(-1);let c=0,a=0;
  if(base==='eyes'&&tier>=1&&t.has('v35-dim-sight')&&attribute==='mind')c=1;
  if(base==='eyes'&&tier>=2&&attribute==='precision'&&(t.has('v35-ranged-attack')||t.has('v35-called-shot')))a=1;
  if(base==='filter'&&attribute==='resistance'&&(t.has('v35-poison-dysentery')||tier>=2&&t.has('v35-radiation-disease')))c=tier>=2?2:1;
  if(base==='arm'&&attribute==='power'&&t.has('v35-grapple-crush'))c=1;
  if(base==='forearm'&&['power','precision'].includes(attribute)&&t.has('v35-cut-pry'))c=1;
  if(base==='heart'&&attribute==='resistance'&&t.has('v35-fatigue-shock'))c=1;
  if(base==='jack'&&attribute==='mind'&&(t.has('v35-hardwired-hack')||tier>=2&&t.has('v35-unshielded-machine')))c=tier>=2&&t.has('v35-unshielded-machine')?2:1;
  const prior=families.get(base);
  if(!prior||tier>prior.tier||tier===prior.tier&&(c+a>prior.coins+prior.auto))families.set(base,{tier,coins:c,auto:a,name:i.name});
 }
 for(const x of families.values()){coins+=x.coins;autoSuccesses+=x.auto;if(x.coins||x.auto)notes.push(x.name+': '+(x.coins?(x.coins>0?'+':'')+x.coins+' contextual attribute ':'')+(x.auto?'+'+x.auto+' automatic success':''));}
 const shield=mindShieldingBonus(items,effects,attribute,tags);if(shield){coins+=shield;notes.push('Mind Shielding: +'+shield+' against mental intrusion.');}
 const heart=surgeBonus(items,surge,combat,attribute,tags);if(heart){autoSuccesses+=heart;notes.push('Synthetic Heart: +1 automatic success during current round.');}
 return {coins,autoSuccesses,notes};
}
