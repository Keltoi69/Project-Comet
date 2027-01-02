import {OCCUPATION_NARRATIVES} from './v3-occupation-narratives.mjs';
// Canonical Core v3, chapter 2; occupation feature definitions and language grants.
export const OCCUPATION_CONTRACT = Object.freeze({
  "The Liaison": {
    "ancient": 1,
    "modern": 2,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-406",
        "name": "Noblesse obliges",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-407",
        "name": "The Seal",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-408",
        "name": "Good Breeding",
        "kind": "check",
        "summary": "+1 automatic success on mutation resistance"
      }
    ]
  },
  "Statesmen": {
    "ancient": 0,
    "modern": 3,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-415",
        "name": "It's still politics to me",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-417",
        "name": "Natural Leader",
        "kind": "check",
        "summary": "+1 automatic success when swaying a large group"
      }
    ]
  },
  "Negotiators": {
    "ancient": 0,
    "modern": 2,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-430",
        "name": "What seems to be the problem here",
        "kind": "skill",
        "summary": "+1 Negotiation rank, independent of purchased starting ranks"
      },
      {
        "id": "occ-432",
        "name": "Cultural Adaptability",
        "kind": "check",
        "summary": "Difficulty −2 when mediating disputes or fostering alliances; other faction-knowledge bonuses require WM adjudication"
      }
    ]
  },
  "Lairds": {
    "ancient": 1,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-453",
        "name": "Ways of Old",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-455",
        "name": "Mark of Station",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Psychshows": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-468",
        "name": "Psychshow",
        "kind": "existing",
        "summary": "Tier-1 latent power; existing corruption-threshold upgrade workflow subject to WM"
      },
      {
        "id": "occ-477",
        "name": "S.E.L.L.'s Chosen Children",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Gnodes": {
    "ancient": 0,
    "modern": 1,
    "mode": "spokenOnly",
    "features": [
      {
        "id": "occ-490",
        "name": "Unpredictable Abilities",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-492",
        "name": "Physical Deformities",
        "kind": "creation",
        "summary": "Three tier-1 mutations, no advancement of those mutations"
      }
    ]
  },
  "Golem Crafter": {
    "ancient": 1,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-511",
        "name": "Star Metal Mastery",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-512",
        "name": "Sentient Creations",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Mechanic": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-523",
        "name": "Machine Whisperer",
        "kind": "check",
        "summary": "Ordinary or tech crafting difficulty −1"
      },
      {
        "id": "occ-524",
        "name": "Gem Enhancement",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Clockheads": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-538",
        "name": "Golem Taming",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-539",
        "name": "Augmentation Mastery",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "The Spirited": {
    "ancient": 1,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-557",
        "name": "Gem Augmentation",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-558",
        "name": "Resilient Constitution",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Lifters": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-571",
        "name": "Suit Augmentation",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-572",
        "name": "Repair Proficiency",
        "kind": "check",
        "summary": "+1 automatic success repairing own lifter suit"
      }
    ]
  },
  "Mantled": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-585",
        "name": "Star Metal Alloy Weave",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-586",
        "name": "Weapon Mastery",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Sacred Alchemist": {
    "ancient": 1,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-604",
        "name": "Chymist",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-605",
        "name": "Touchstone",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Field Medic": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-620",
        "name": "Dammit, I'm a doctor, not a miracle worker",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-621",
        "name": "Hey! You’re working with a professional here",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-622",
        "name": "Waste not",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Cyber Shaman": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-635",
        "name": "Better Than Dead",
        "kind": "manual",
        "summary": "100 TC Star Metal for graft; extraordinary replacement requires 2 heads from 3 flips"
      },
      {
        "id": "occ-636",
        "name": "Improvise",
        "kind": "manual",
        "summary": "10 minutes, direction and distance to suitable material"
      },
      {
        "id": "occ-637",
        "name": "I am the Treatment",
        "kind": "creation",
        "summary": "Medical tool or relic integrated into body; WM verifies integration"
      }
    ]
  },
  "Spellbrand Illuminator": {
    "ancient": 1,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-654",
        "name": "Illumination",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-655",
        "name": "Print Making",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-656",
        "name": "Weapon Specialty Training",
        "kind": "manual",
        "summary": "Choose specialty weapon; no numerical bonus specified"
      }
    ]
  },
  "Specialists": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-669",
        "name": "Synapsearms",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-671",
        "name": "Packing",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-673",
        "name": "Neural Limits",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Blender": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-687",
        "name": "Synapsearm Mk 2",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-689",
        "name": "Genetic Lottery",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Oracles": {
    "ancient": 1,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-713",
        "name": "The Great Link",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-714",
        "name": "Manifest",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Jacks": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-727",
        "name": "Jacking in",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-728",
        "name": "Download",
        "kind": "manual",
        "summary": "While synchronized with functional AI, gain two ranks in an appropriate skill; WM confirms scope"
      }
    ]
  },
  "Mech Therapists": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-740",
        "name": "Tell me all About it",
        "kind": "skill",
        "summary": "Access to Therapy; no free rank specified"
      },
      {
        "id": "occ-741",
        "name": "Whatever it takes",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Aetheric Pilots": {
    "ancient": 1,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-759",
        "name": "Aviation Mastery",
        "kind": "manual",
        "summary": "Mounted aerial maneuver/combat Precision +1; active linked Aether Glider and aerial context"
      },
      {
        "id": "occ-760",
        "name": "Aetheric Bond",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Tamers": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-773",
        "name": "Born to Ride",
        "kind": "manual",
        "summary": "On own Thunderhorse, Precision +1 during first three combat rounds"
      },
      {
        "id": "occ-774",
        "name": "AI Companionship",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Symbiants": {
    "ancient": 0,
    "modern": 1,
    "mode": "spokenOnly",
    "features": [
      {
        "id": "occ-787",
        "name": "Telepathic Link",
        "kind": "manual",
        "summary": "Shared mount corruption contributes to effective threshold, without copying the mount’s corruption into personal resources"
      },
      {
        "id": "occ-788",
        "name": "Beast Mastery",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      }
    ]
  },
  "Starlight Delver": {
    "ancient": 1,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-805",
        "name": "Delvers Rod",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-806",
        "name": "Delvers Companion",
        "kind": "creation",
        "summary": "Required companion animal choice"
      }
    ]
  },
  "Stellar Scraper": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-819",
        "name": "Nematic Multi-tool",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-820",
        "name": "Scrapper Drones",
        "kind": "creation",
        "summary": "Two Scrapper Drones from kit"
      }
    ]
  },
  "Star Wranglers": {
    "ancient": 0,
    "modern": 1,
    "mode": "speakRead",
    "features": [
      {
        "id": "occ-834",
        "name": "Liquid Metal Augmentation",
        "kind": "narrative",
        "summary": "WasteMaster adjudication; no fixed numeric modifier specified."
      },
      {
        "id": "occ-835",
        "name": "Augmented Companion",
        "kind": "creation",
        "summary": "Augmented Companion Beast from kit"
      }
    ]
  }
});

export function occupationFeatures(name) { return (OCCUPATION_CONTRACT[name]?.features ?? []).map(row=>({...row,description:OCCUPATION_NARRATIVES[row.id]??row.summary})); }
export function occupationLanguageChoices(name) {
 const row=OCCUPATION_CONTRACT[name]; if (!row) return [];
 return ['ancient','modern'].filter(era=>row[era]).map(era=>({
  category:'language',type:'v3-'+era+'-language',quantity:row[era],source:name+' Kit',
  text:'Choose '+row[era]+' '+era+' language'+(row[era]===1?'':'s')+' you can '+(row.mode==='speakRead'?'speak and read':'speak')+'.',
  allowedTypes:['language'],grantMode:row.mode,preventDuplicateWithinSource:true,
  localLanguagePrompt:era==='modern',filter:{v3LanguageEra:era,v3LanguageLiteracy:row.mode==='speakRead'}
 }));
}
// Local languages may include a written form; the WM names the specific language
// during the existing local-language grant prompt. Species-only tongues are excluded.
export function acceptsOccupationLanguage(doc,era,literate) {
 if(!era) return true;
 const tags=new Set((doc.system?.choiceTags??[]).map(x=>String(x).toLowerCase()));
 const local=tags.has('local')&&tags.has('wm-generated');
 if(!tags.has(era)||tags.has('derived')||tags.has('fixed-grant-base')||tags.has('racial')||tags.has('optional')) return false;
 return local || (doc.system?.spoken===true && (!literate||doc.system?.read===true));
}
export function speciesLanguageGrants(name,rows=[]) {
 return rows.map(row=>['High Born','Wiseacres','Commoners'].includes(name)&&row.name==='Mystongue'
  ? {...row,grantMode:'readWrite',spoken:false,read:true,write:true}:row);
}
// Preserve distinct explicit tags when combining species context and occupation prompts.
export function checkContextTags(value) {
 const rows=Array.isArray(value)?value:typeof value==='string'?value.split(/[,;|]/):[];
 return [...new Set(rows.filter(t=>typeof t==='string').map(t=>t.trim().toLowerCase()).filter(Boolean))];
}
export function checkContextText(context={}) {
 return [context.targetType,context.target,context.relationship,...checkContextTags(context.tags)].filter(x=>typeof x==='string').join(' ');
}
export function occupationCheckAdjustments(name,context={}) {
 const tags=new Set(checkContextTags(context.tags));
 let autoSuccesses=0,difficultyReduction=0;const notes=[];
 const add=(id,bonus,reduce)=>{autoSuccesses+=bonus;difficultyReduction+=reduce;notes.push(occupationFeatures(name).find(row=>row.id===id)?.summary);};
 if(name==='The Liaison'&&tags.has('resist-mutation'))add('occ-408',1,0);
 if(name==='Statesmen'&&tags.has('sway-large-group'))add('occ-417',1,0);
 if(name==='Negotiators'&&tags.has('mediate-factions'))add('occ-432',0,2);
 if(name==='Mechanic'&&(tags.has('ordinary-crafting')||tags.has('tech-crafting')))add('occ-523',0,1);
 if(name==='Lifters'&&tags.has('repair-own-lifter-suit'))add('occ-572',1,0);
 return {autoSuccesses,difficultyReduction,notes:notes.filter(Boolean)};
}
export const OCCUPATION_CHECK_OPTIONS=Object.freeze({
 'The Liaison':[['resist-mutation','Resist mutation']],
 'Statesmen':[['sway-large-group','Sway the opinions of a large group']],
 'Negotiators':[['mediate-factions','Mediate disputes or foster alliances between factions']],
 'Mechanic':[['ordinary-crafting','Craft ordinary objects'],['tech-crafting','Craft tech objects']],
 'Lifters':[['repair-own-lifter-suit','Repair own lifter suit']]
});
export function occupationSkillRank(name,skill,rank=0) {
 return name==='Negotiators'&&String(skill).trim().toLowerCase()==='negotiation'?Math.min(3,Math.max(0,Number(rank)||0)+1):rank;
}

// Only verified, active inventory mounts qualify; never alter the stored attribute.
export function occupationPrecisionBonus(name, {attribute, rideName, ownedRide=false, combatRound=0, aerial=false}={}) {
 if(attribute!=='precision'||!ownedRide)return 0;
 if(name==='Aetheric Pilots'&&aerial&&rideName==='Aether Glider')return 1;
 if(name==='Tamers'&&rideName==='Thunderhorse'&&Number.isInteger(combatRound)&&combatRound>=1&&combatRound<=3)return 1;
 return 0;
}
export function occupationalDownloadRank(name,rank,confirmed=false) {
 return name==='Jacks'&&confirmed?Math.min(3,Math.max(0,Number(rank)||0)+2):rank;
}
// This gate targets only grants from the selected occupation, not unrelated cargo.
export const REQUIRED_OCCUPATION_ASSETS=Object.freeze({
 'Negotiators':{kind:'companion',count:1},'Aetheric Pilots':{kind:'vehicle',name:'Aether Glider',count:1},
 'Tamers':{kind:'vehicle',name:'Thunderhorse',count:1},'Symbiants':{kind:'companion',count:1},
 'Starlight Delver':{kind:'companion',count:1},'Star Wranglers':{kind:'companion',tag:'augmented-companion',count:1},
 'Stellar Scraper':{kind:'companion',name:'Scrapper Drones',count:2}
});
export function occupationAssetCandidates(name,items=[]) {
 const spec=REQUIRED_OCCUPATION_ASSETS[name];if(!spec)return [];
 const sources=new Set([name,name+' Kit',name+' Occupation Kit']);
 return Array.from(items).filter(i=>sources.has(i.flags?.crichtonis?.creationGrantOrigin)&&
  i.system?.controlledAsset?.kind===spec.kind&&(!spec.name||i.name===spec.name)&&(!spec.tag||i.system?.choiceTags?.includes(spec.tag)));
}

// Canon v3 species constraints. Learning to comprehend a language is distinct
// from using it expressively; GeneLock protects the character's starting genome.
export function toilerExpressionAllowed(actor,language,message){
 if(!/^toilers?$/i.test(String(actor?.system?.species??'').trim())||/^crystallin$/i.test(String(language??'').trim()))return true;
 return String(message??'').trim().split(/\s+/u).filter(Boolean).length<=1;
}
export function genomeLocked(actor){
 return /^(?:chasers?|(?:the )?foo)$/i.test(String(actor?.system?.species??'').trim())||
 Array.from(actor?.items??[]).some(i=>['feat','mutation'].includes(i.type)&&/^gene(?:tic)?[\s-]*lock$/i.test(String(i.name??'').trim())&&i.system?.active!==false&&i.system?.disabled!==true);
}
export function mutationAcquisitionBlocked(actor){
 return actor?.type==='character'&&actor.system?.creation?.finalized===true&&genomeLocked(actor);
}
export function speciesRoleReview(species,background,occupation){
 const s=String(species??'').trim().toLowerCase();
 if(!background&&!occupation)return '';
 if(/^(the )?foo$/.test(s))return 'Confirm that this background and occupation are inherited from the character’s parents, or explicitly approve the socially stigmatized exception.';
 if(s==='high born')return 'Confirm that both background and occupation support the Great Truth.';
 if(/^chasers?$/.test(s))return 'Confirm the four free attribute points relate to the character’s inherited mutations.';
 if(/^toilers?$/.test(s))return 'Confirm the four free attribute points reflect the role filled by the character’s ancestors.';
 return '';
}
export function graftOutcome(outlandish,flips=[]){
 if(!outlandish)return {success:true,flips:[],successes:0};
 if(flips.length!==3||flips.some(x=>x!==0&&x!==1))throw Error('An outlandish graft requires exactly three settled coins.');
 const successes=flips.reduce((a,b)=>a+b,0);return {success:successes>=2,flips:[...flips],successes};
}
