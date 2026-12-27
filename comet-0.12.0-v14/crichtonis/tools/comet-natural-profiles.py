import json,hashlib,copy
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'compendium-source'
# source aliases only for equivalent attack forms; provisional anatomy requires WM confirmation
profiles=[
('Rustback Scorpion','small',[('Venomous Stinger','Stinger')]),('Desert Viper','small',[('Bite','Bite'),('Venomous Bite','Bite')]),('Wasteland Coyote','small',[('Bite','Bite'),('Raking Claws','Claws')]),('Scavenger Rat','small',[('Bite','Bite')]),('Dustwing Bat','small',[('Bite','Bite'),('Claws','Claws')]),('Abyssal Leviathan','massive',[('Body Slam','Body Slam')]),('Frostfire Wyrm','large',[('Bite','Bite'),('Claws','Claws')]),('Muttie Pack Hunter','ordinary',[('Bite','Bite'),('Raking Claws','Claws')]),('Swamp Mire-Leaper','ordinary',[('Bite','Bite'),('Body Slam','Body Slam')]),('Selenium Shade Beast','ordinary',[('Raking Claws','Claws'),('Bite','Bite')]),('Iodine Smoke Caster','ordinary',[('Bite','Bite')]),('Dust Burrower','ordinary',[('Bite','Bite'),('Body Slam','Body Slam')]),('Delver Hound Companion','small',[('Bite','Bite')]),('Symbiant Bonded Mount Beast','large',[('Body Slam','Body Slam')]),('Glow-Plague Wretch','ordinary',[('Filth Claws','Claws'),('Diseased Bite','Bite')]),('Antoid Tunnel Soldier','ordinary',[('Mandibles','Bite')]),('Scorpioid Stinger','ordinary',[('Tail Stinger','Stinger'),('Claws','Claws')]),('Quartz Carapace Brute','large',[('Horn Charge','Horns/Tusks'),('Crystal Slam','Body Slam')]),('Tellurium Frost Maw','ordinary',[('Frozen Bite','Bite'),('Claw Rake','Claws')]),('Cyber Serpent','ordinary',[('Bite','Bite')]),('Augmented Star Wrangler Companion',None,[])]
source={name:(f'D137e-{n:02}',size,forms) for n,(name,size,forms) in enumerate(profiles,1)}
for f in ['adversaries','companion-creatures']:
 p=root/(f+'.json');a=json.loads(p.read_text())
 for x in a:
  if x['name'] not in source:continue
  decision,size,forms=source[x['name']];x.setdefault('flags',{}).setdefault('crichtonis',{})['cometNaturalDecision']=decision
  for name,form in forms:
   item=next((i for i in x.setdefault('items',[]) if i['name']==name and i['type']=='weapon'),None)
   if item is None:
    item={'_id':hashlib.sha256((x['_id']+':'+name).encode()).hexdigest()[:16],'name':name,'type':'weapon','img':'icons/svg/sword.svg','system':{'description':'Approved provisional natural weapon. WM confirms anatomical eligibility and Reach.','damage':1,'damageType':{'Bite':'piercing','Stinger':'piercing','Claws':'slashing','Horns/Tusks':'piercing','Body Slam':'blunt'}[form],'weaponClass':'natural','range':'Reach'},'flags':{}}
    x['items'].append(item)
   flag=item.setdefault('flags',{}).setdefault('crichtonis',{});flag['cometNatural']={'decision':decision,'form':form,'size':size};flag.pop('profileRequiresWM',None)
   s=item['system'];s['damage']=max(1,max(1,x['system']['attributes']['power']//3)+1+{'small':-1,'ordinary':0,'large':1,'massive':2}[size]);s['damageType']={'Bite':'piercing','Stinger':'piercing','Claws':'slashing','Horns/Tusks':'piercing','Body Slam':'blunt'}[form]
   # Natural direct attacks never apply an unapproved automatic condition.
  print(decision,x['name'],len(forms))
 p.write_text(json.dumps(a,indent=2,ensure_ascii=False)+'\n')
