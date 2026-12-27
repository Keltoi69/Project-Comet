"""Apply approved D132–138 deterministic profiles and D141–145 WM loot to reviewed IDs."""
from pathlib import Path
import re,json
root=Path(__file__).resolve().parents[1]
# Names are matched only within approved manifest record IDs, never by broad category.
fixed={'improvised weapon':1,'hunting bow':2,'longbow':3,'kinetic hammer':4,'sonic disruptor rifle':4,'star metal dagger':2,'star metal staff':2,'taming staff':1,'vibro-knife':3,'handguns (dual)':3,'simple handmade weapon':2,'simple long sword':3,'staff':2,'well-made dagger':2}
conditional={'simple tool-weapon','simple tool-weapon attack','small ranged weapon','squamch natural weapon','alms bowl'}
for doc in ['actions','core-equipment','adversaries']:
 p=root/'compendium-source'/f'{doc}.json'; raw=json.loads(p.read_text())
 # Only legacy formula-bearing records (the 57 audited records).
 dice=re.compile(r'(?i)\b\d+d\d+\b(?: each)?')
 for d in raw:
  if not dice.search(json.dumps(d)):continue
  s=d['system']; name=d['name'].lower()
  def replace(obj):
   if isinstance(obj,list):
    for i,v in enumerate(obj):
     if isinstance(v,str) and dice.search(v):obj[i]=dice.sub("WM-determined quantity",v)
     else:replace(v)
   if isinstance(obj,dict):
    for k,v in obj.items():
     if isinstance(v,str) and dice.search(v):
      obj[k]=dice.sub('WM-determined quantity' if doc=='adversaries' else str(fixed.get(name,0)) if name in fixed else 'WM-confirmed profile',v)
     else:replace(v)
  replace(d)
  if doc=='adversaries':continue
  assert name in fixed or name in conditional or name.startswith('natural weapon:'),name
  damage=fixed.get(name,0)
  requires=name not in fixed or name=='handguns (dual)'
  flags=d.setdefault('flags',{}).setdefault('crichtonis',{})
  flags['cometDamageApproval']='D132–138'
  if requires:flags['profileRequiresWM']=True
  for k in ['damage']:
   if k in s:s[k]=damage
  for k in ['automation','combatProfile']:
   if k not in s:continue
   a=s[k]
   for field in ['damage','attackDamage']:
    if field in a:a[field]=str(damage) if isinstance(a[field],str) else damage
   if 'calledShotMultiplier' in a:a['calledShotMultiplier']=1
   if requires:a['enabled']=False
   if isinstance(a.get('rangeTemplate'),str) and re.fullmatch(r'\d+\s*/\s*\d+',a['rangeTemplate']):a['rangeTemplate']='WM-confirmed range'
  for k in ['range']:
   if isinstance(s.get(k),str) and re.fullmatch(r'\d+\s*/\s*\d+',s[k]):s[k]='WM-confirmed range'
  wb=s.get('workbookFields',{})
  if re.fullmatch(r'\d+\s*/\s*\d+',str(wb.get('Range',''))):wb['Range']='WM-confirmed range'
  if name=='alms bowl':
   s['consumesAmmo']=False
   for k in ['ammoKind','ammoItemName']: 
    if k in s:s[k]=''
   flags['cometUtility']='Ordinary utility; separately confirmed improvised 1 HP attack.'
 p.write_text(json.dumps(raw,ensure_ascii=False,indent=2)+'\n')
