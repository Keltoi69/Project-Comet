// The installed examples suggest attributes; they do not prescribe what skills a character may learn.
export const SKILL_EXAMPLE_ATTRIBUTES=Object.freeze({
  "01001100 01100001 01101110 01100111 01110101 01100001 01100111 01100101 (read)": "mind",
  "01001100 01100001 01101110 01100111 01110101 01100001 01100111 01100101 (spoken)": "mind",
  "01001100 01100001 01101110 01100111 01110101 01100001 01100111 01100101 (write)": "mind",
  "agility": "precision",
  "alchemy": "mind",
  "ambush": "tact",
  "ambush hunting": "power",
  "ambush sense": "tact",
  "animal calming": "tact",
  "animal handling": "tact",
  "animal husbandry": "tact",
  "anti-magic": "mind",
  "arcana": "mind",
  "archaeology": "mind",
  "archery": "precision",
  "area control": "mind",
  "area denial": "mind",
  "athletics": "power",
  "awareness": "mind",
  "beast (spoken)": "mind",
  "bite": "power",
  "body": "resistance",
  "body shielding": "power",
  "brawl": "power",
  "breath weapon": "power",
  "burrowing": "mind",
  "butchery": "mind",
  "buzz (spoken)": "mind",
  "carcass handling": "mind",
  "cave travel": "mind",
  "charge": "mind",
  "claws": "power",
  "climbing": "precision",
  "cold aura": "mind",
  "contortion": "mind",
  "conviction": "tact",
  "craft": "mind",
  "crystallin (read)": "mind",
  "crystallin (spoken)": "mind",
  "crystallin (write)": "mind",
  "culinary arts": "tact",
  "deception": "tact",
  "defense": "mind",
  "detection": "mind",
  "disease spread": "resistance",
  "diving": "mind",
  "drag down": "mind",
  "dream invasion": "mind",
  "echolocation": "mind",
  "empathy": "tact",
  "endurance": "resistance",
  "energy-weapon familiarity": "mind",
  "escape artistry": "precision",
  "evasion": "precision",
  "expedition planning": "mind",
  "feeding adaptation": "mind",
  "fishing": "mind",
  "flight": "precision",
  "foraging": "mind",
  "formation fighting": "mind",
  "frenzy": "resistance",
  "gambling intuition": "mind",
  "gardening": "mind",
  "gliding": "mind",
  "grapple": "power",
  "guard duty": "tact",
  "guarding": "tact",
  "gunnery": "power",
  "hacking": "mind",
  "hazard handling": "mind",
  "hazard timing": "mind",
  "heat-source detection": "mind",
  "heavy weapons": "power",
  "hunting": "power",
  "infiltration": "precision",
  "initiative drills": "mind",
  "insect keeping": "mind",
  "insight": "mind",
  "interrogation": "mind",
  "intimidation": "tact",
  "juggling": "precision",
  "kings (read)": "mind",
  "kings (spoken)": "mind",
  "kings (write)": "mind",
  "language": "mind",
  "leadership": "tact",
  "leap": "power",
  "lore": "mind",
  "machinist": "mind",
  "marksmanship": "precision",
  "medicine": "mind",
  "melee": "power",
  "might": "power",
  "mind": "mind",
  "misdirection": "mind",
  "mounted combat": "mind",
  "musicianship": "tact",
  "mutation control": "resistance",
  "mystongue (read)": "mind",
  "mystongue (spoken)": "mind",
  "mystongue (write)": "mind",
  "navigation": "mind",
  "negotiation": "tact",
  "night navigation": "mind",
  "occult": "mind",
  "pack hunting": "power",
  "perception": "mind",
  "performance": "tact",
  "persuasion": "tact",
  "power": "mind",
  "presence": "tact",
  "protocol defense": "mind",
  "psy": "mind",
  "psy use": "mind",
  "radiation awareness": "mind",
  "ranged": "precision",
  "resistance": "resistance",
  "restraint": "mind",
  "restraint protocols": "mind",
  "retrieval": "mind",
  "riding": "precision",
  "ritualism": "mind",
  "rooftop travel": "mind",
  "rough terrain handling": "mind",
  "ruin delving": "mind",
  "sanitation expert": "mind",
  "scavenge": "mind",
  "scouting": "mind",
  "security protocols": "mind",
  "shield use": "mind",
  "shock delivery": "mind",
  "signaling": "mind",
  "sound tracking": "mind",
  "squamch (spoken)": "mind",
  "stabilization": "mind",
  "stealth": "precision",
  "sun-cycle planning": "mind",
  "suppression": "mind",
  "surgery": "mind",
  "survival": "mind",
  "swarm tactics": "tact",
  "swimming": "precision",
  "tact": "tact",
  "tactics": "tact",
  "tech": "mind",
  "tech use": "mind",
  "time tricks": "mind",
  "tinkering": "mind",
  "tool handling": "mind",
  "toxin handling": "mind",
  "tracking": "mind",
  "trade talk (read)": "mind",
  "trade talk (spoken)": "mind",
  "trade talk (write)": "mind",
  "trample": "power",
  "venom use": "resistance",
  "vermin handling": "mind",
  "vermin lore": "mind",
  "vibration sensing": "mind",
  "warp movement": "mind",
  "weather-reading": "mind",
  "will": "mind",
  "wrestling escapes": "precision"
});
export const CORE_SKILL_EXAMPLES=Object.freeze([
  {
    "name": "Archaeology",
    "attribute": "mind",
    "rank": 0
  },
  {
    "name": "Marksmanship",
    "attribute": "precision",
    "rank": 0
  },
  {
    "name": "Sanitation Expert",
    "attribute": "mind",
    "rank": 0
  },
  {
    "name": "Machinist",
    "attribute": "mind",
    "rank": 0
  },
  {
    "name": "Swimming",
    "attribute": "precision",
    "rank": 0
  },
  {
    "name": "Culinary Arts",
    "attribute": "tact",
    "rank": 0
  },
  {
    "name": "Musicianship",
    "attribute": "tact",
    "rank": 0
  },
  {
    "name": "Animal Husbandry",
    "attribute": "tact",
    "rank": 0
  }
]);

const attrs=new Set(['mind','power','resistance','precision','tact']);
export function addSkillExamples(existing=[], examples=CORE_SKILL_EXAMPLES){
 const rows=Array.from(existing??[],s=>({...s})),seen=new Set(rows.map(s=>String(s.name??'').trim().toLowerCase()));
 for(const example of examples){
  const name=String(example.name??'').trim(),key=name.toLowerCase(),attribute=String(example.attribute??'').toLowerCase();
  if(!name||seen.has(key)||!attrs.has(attribute))continue;
  rows.push({name,attribute,rank:0,confirmed:true});seen.add(key);
 }
 return rows;
}
export function sourceSkillRows(value){
 // Legacy comma-separated source descriptions supplied names, never ranks.
 if(typeof value==='string')return [...new Set(value.split(/[,;]+/).map(n=>n.trim()).filter(Boolean))].map(name=>({name,attribute:SKILL_EXAMPLE_ATTRIBUTES[name.toLowerCase()]??'mind',rank:0,confirmed:false}));
 if(!Array.isArray(value))return [];
 return value.flatMap(row=>typeof row==='string'?sourceSkillRows(row):row?.confirmed!==true&&Number(row?.rank??0)===0&&/[,;]/.test(row?.name??'')?sourceSkillRows(row.name):[row]);
}
export function confirmedSkillRank(skill){
 const n=Number(skill?.rank);
 return skill?.confirmed===false||!Number.isInteger(n)||n<0||n>3?0:n;
}
export function validSkillRow({name,attribute,rank}={}){
 const n=Number(rank);return !!String(name??'').trim()&&attrs.has(attribute)&&String(rank??'').trim()!==''&&Number.isInteger(n)&&n>=0&&n<=3;
}
