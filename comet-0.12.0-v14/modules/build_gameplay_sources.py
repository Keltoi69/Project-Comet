"""Source-verified modular copies, NPC profiles, mapless scene prep and separately releasable handout journals."""
from pathlib import Path
from docx import Document
from hashlib import sha256
from html import escape
import json,copy,re
root=Path(__file__).resolve().parent
v3=root.parent/'publication/v3-layout-working'
base=root.parent/'system/compendium-source'
def id(s):return sha256(s.encode()).hexdigest()[:16]
def source(p,needle):f=next(v3.glob('*'+needle+'*'));return f,Document(f)
def put(mod,pack,kind,records,label):
 p=root/mod;manifest=json.loads((p/'module.json').read_text());manifest['packs']=[x for x in manifest['packs'] if x['name']!=pack]+[{'name':pack,'label':label,'path':'packs/'+pack,'type':kind,'ownership':{'PLAYER':'NONE','ASSISTANT':'OWNER'}}]
 (p/'module.json').write_text(json.dumps(manifest,indent=2)+'\n');(p/'compendium-source'/f'{pack}.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
 print(mod,kind,pack,len(records))
def table_values(t,r):return [c.text for c in t.rows[r].cells]
def note(cols,vals):return '<table><tbody>'+''.join('<tr><th>'+escape(k)+'</th><td>'+escape(v).replace('\n','<br>')+'</td></tr>' for k,v in zip(cols,vals))+'</tbody></table>'
def norm(s):return ' '.join(s.casefold().split())
def item_source_copy(x,pack,ref):
 c=copy.deepcopy(x); c.setdefault('flags',{}).setdefault('crichtonis',{}).update({'cometOptionalCopy':True,'cometBaseSourceUuid':'Compendium.crichtonis.crichtonis-'+pack+'.Item.'+x['_id'],'cometSourceAnchor':ref,'cometNoEntitlementTransfer':True})
 return c
# Gear Box: role-qualified exact names from its six appendix index tables. Never remove base items.
mod='crichtonis-gear-box';f,d=source(mod,'gear_box');items=[];audit=[];seen=set()
for tid,pack in [(44,'core-equipment'),(45,'consumables-materials'),(46,'mounts-vehicles'),(47,'mount-modules')]:
 pool=json.loads((base/f'{pack}.json').read_text())
 for rid,r in enumerate(d.tables[tid].rows[1:],2):
  name,kind,*_= [c.text for c in r.cells];matches=[x for x in pool if norm(x['name'])==norm(name)]
  if len(matches)==1 and matches[0]['type']!='reference' and matches[0]['_id'] not in seen:
   x=matches[0];seen.add(x['_id']);items.append(item_source_copy(x,pack,f'{f.name} T{tid+1} R{rid}'));audit.append({'name':name,'table':tid+1,'row':rid,'baseId':x['_id'],'status':'optional copy, base retained'})
  else:audit.append({'name':name,'table':tid+1,'row':rid,'status':'not copied: duplicate, reference or ambiguous/missing exact match'})
# D184: catalogue links, never duplicate base item records. Only D180–182 are independent optional items.
p=root/mod;catalog=json.loads((p/'compendium-source/catalog.json').read_text())
byanchor={x['flags']['crichtonis']['cometSourceAnchor']:x for x in items}
for row in catalog:
 flag=row['flags']['crichtonis'];ref=f"{f.name} T{flag['table']} R{flag['row']}"
 match=byanchor.get(ref)
 if match:
  uuid=match['flags']['crichtonis']['cometBaseSourceUuid'];flag['cometBaseSourceUuid']=uuid
  content=row['pages'][0]['text']['content'];content=re.sub(r'<p>Base record: @UUID[^<]*</p>','',content)
  row['pages'][0]['text']['content']=content+'<p>Base record: @UUID['+uuid+']{'+escape(match['name'])+'}</p>'
  # Do not create a second Item record.
variants=[]
orig=json.loads((base/'core-equipment.json').read_text())
for decision,old,name,size,weight,description in [
 ('D180','Ritual Veil','Ceremonial Ritual Veil','small','0.5 lb','Individually decorated materials and devotional symbols. A face and head covering used in rites or focus work.'),
 ('D181','Wand Holster','Fitted Wand Holster','small','0.5 lb','Fitted to a named wand or short focus; the WM confirms fit. No additional action or bonus.'),
 ('D182','Maintenance Harness','Field Maintenance Harness','reg','3 lb','Modular organizers for named tools used in machine maintenance. No repair, load or movement bonus.')]:
 x=next(i for i in orig if i['name']==old);v={'_id':id(mod+':'+decision),'name':name,'type':'gear','img':'icons/svg/item-bag.svg','system':{'description':description,'size':size,'weight':weight,'value':'WM priced','itemHealth':x['system']['itemHealth'],'gemSlots':0,'quantity':1},'flags':{'crichtonis':{'cometVariantDecision':decision,'cometBaseSourceUuid':'Compendium.crichtonis.crichtonis-core-equipment.Item.'+x['_id'],'cometBaselineHealthProvisional':True,'cometNoEntitlementTransfer':True}}}
 variants.append(v)
put(mod,'equipment-items','Item',variants,'Gear Box — three approved optional variants')

# Actor roles remain distinct from vehicle/companion equipment.
actors=[]
for tid,pack in [(48,'vehicles-mechs'),(49,'companion-creatures')]:
 pool=json.loads((base/f'{pack}.json').read_text())
 for rid,r in enumerate(d.tables[tid].rows[1:],2):
  vals=[c.text for c in r.cells];match=[x for x in pool if norm(x['name'])==norm(vals[0])]
  if len(match)==1:
   x=copy.deepcopy(match[0]);x.setdefault('flags',{}).setdefault('crichtonis',{}).update({'cometOptionalCopy':True,'cometBaseSourceUuid':'Compendium.crichtonis.crichtonis-'+pack+'.Actor.'+x['_id'],'cometSourceAnchor':f'{f.name} T{tid+1} R{rid}'})
   actors.append(x)
  else:audit.append({'name':vals[0],'table':tid+1,'row':rid,'status':'actor identity requires review'})
for x in actors:
 flag=x['flags']['crichtonis'];anchor=flag['cometSourceAnchor'];m=re.search(r'T(\d+) R(\d+)$',anchor)
 for row in catalog:
  rf=row['flags']['crichtonis']
  if (rf['table'],rf['row'])==(int(m[1]),int(m[2])):
   uuid=flag['cometBaseSourceUuid'];rf['cometBaseSourceUuid']=uuid
   row['pages'][0]['text']['content']=re.sub(r'<p>Base actor: @UUID[^<]*</p>','',row['pages'][0]['text']['content'])+'<p>Base actor: @UUID['+uuid+']{'+escape(x['name'])+'}</p>'
(p/'compendium-source/catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
manifest=json.loads((p/'module.json').read_text());manifest['packs']=[x for x in manifest['packs'] if x['name']!='equipment-actors'];(p/'module.json').write_text(json.dumps(manifest,indent=2)+'\n')
import shutil
(p/'compendium-source/equipment-actors.json').unlink(missing_ok=True)
shutil.rmtree(p/'packs/equipment-actors',ignore_errors=True)
print('Gear Box base item links',len(items),'base actor links',len(actors))
for row in audit:
 if row.get('baseId'):row['status']='linked existing base item; no duplicate or transfer'

(root/'gameplay-source-audit.json').write_text(json.dumps(audit,indent=2))
# Adventures: exact stat rows, no guessed weapons/damage/loot or speed. Actor note records unconfirmed inputs.
def actor(mod,name,ats,ref,body,speed=None,role=''):
 key=mod+':actor:'+ref
 return {'_id':id(key),'name':name,'type':'npc','img':'icons/svg/mystery-man.svg','ownership':{'default':0},'system':{'attributes':dict(zip(['mind','power','resistance','precision','tact'],ats)),'movement':{'speed':speed if speed is not None else 0},'role':role,'sourcePageRef':ref,'biography':body,'wastemasterNotes':('WM: confirm anatomy, HP, action profile, movement/terrain and equipment before use. No automatic reward. '+('Speed absent from this stat row; 0 is a staging sentinel, not a canonical speed.' if speed is None else 'Source movement qualifier remains in notes.'))},'items':[],'effects':[],'flags':{'crichtonis':{'cometSourceAnchor':ref,'cometAdventureDraft':True,'cometUnverifiedAnatomy':True,'cometUnverifiedSpeed':speed is None}}}
def put_handout(mod,f,d,indices):
 rows=[]
 for n in indices:
  name=d.paragraphs[n].text;body=d.paragraphs[n+1].text
  assert name.startswith('Handout') and body
  key=mod+':handout:'+str(n)
  rows.append({'_id':id(key),'name':name,'ownership':{'default':0},'pages':[{'_id':id(key+':page'),'name':name,'type':'text','text':{'format':1,'content':'<p>'+escape(body).replace('\n','<br>')+'</p>'}}],'flags':{'crichtonis':{'cometSourceAnchor':f'{f.name} paragraph {n+1}–{n+2}','cometPlayerHandout':True}}})
 put(mod,'player-handouts','JournalEntry',rows,'Player handouts — WM preview; explicit reveal only')
def scene(mod,name,ref):
 # No map supplied; no invented dimensions, grid scale, tokens, walls, sounds, notes or terrain. Foundry defaults are staging only.
 return {'_id':id(mod+':scene:'+ref),'name':name+' (WM staging)','navigation':False,'ownership':{'default':0},'active':False,'flags':{'crichtonis':{'cometSourceAnchor':ref,'cometMaplessStaging':True,'cometNeedsWMScale':True}}}
mod='crichtonis-lights-in-the-deep';f,d=source(mod,'lights_in');rows=[]
for rid in range(1,len(d.tables[45].rows)):
 vals=table_values(d.tables[45],rid);a=[int(re.search(k+r'\s+(\d+)',vals[2]).group(1)) for k in ['Mind','Power','Resistance','Precision','Tact']]
 sp=int(re.search(r'Speed\s+(\d+)',vals[2]).group(1))
 rows.append(actor(mod,vals[0],a,f'{f.name} T46 R{rid+1}',note(table_values(d.tables[45],0),vals),sp,vals[1]))
put(mod,'adventure-actors','Actor',rows,'Lights in the Deep — sourced stat profiles')
put_handout(mod,f,d,list(range(834,865,5)))
put(mod,'location-scenes','Scene',[scene(mod,table_values(d.tables[7],r)[0],f'{f.name} T8 R{r+1}') for r in range(1,len(d.tables[7].rows))],'Lights in the Deep — mapless location staging')
mod='crichtonis-pit-of-perdition';f,d=source(mod,'pit_of');rows=[]
for i,name in zip(range(76,81),['Chief Brutok','Seer Halda','Rael','Dr. Alix Venn','Elda']):
 vals=table_values(d.tables[i],1);rows.append(actor(mod,name,list(map(int,vals[:5])),f'{f.name} T{i+1} R2',note(table_values(d.tables[i],0),vals)))
for r in range(1,len(d.tables[81].rows)):
 vals=table_values(d.tables[81],r);rows.append(actor(mod,vals[0],list(map(int,vals[1:6])),f'{f.name} T82 R{r+1}',note(table_values(d.tables[81],0),vals)))
put(mod,'adventure-actors','Actor',rows,'Pit of Perdition — sourced stat profiles')
put_handout(mod,f,d,list(range(553,572,2))+[574])
scenes=[]
for i in range(60,74):
 e=d.tables[i]._tbl
 while e is not None:
  t=''.join(e.xpath('.//w:t/text()')).strip();ps=e.xpath('./w:pPr/w:pStyle/@w:val')
  if ps and ps[0].startswith('Heading') and t:break
  e=e.getprevious()
 assert e is not None
 scenes.append(scene(mod,t,f'{f.name} T{i+1}'))
put(mod,'location-scenes','Scene',scenes,'Pit of Perdition — mapless location staging')
# Exact, independently named source equipment only; no automatic NPC equipment grant.
for mod,needle,idx in [('crichtonis-lights-in-the-deep','lights_in',45),('crichtonis-pit-of-perdition','pit_of',81)]:
 f,d=source(mod,needle);pool=json.loads((base/'core-equipment.json').read_text());found={}
 for rid,row in enumerate(d.tables[idx].rows[1:],2):
  vals=[c.text for c in row.cells];s=vals[3]+' '+vals[-1] if needle=='lights_in' else vals[-1]
  for item in pool:
   if len(item['name'])>=5 and item['type'] in ['weapon','gear','tool','armor','ammo','container'] and re.search(r'(?<![\w-])'+re.escape(item['name'])+r'(?![\w-])',s,re.I):
    found[item['_id']]=item_source_copy(item,'core-equipment',f'{f.name} T{idx+1} R{rid} (optional WM equipment choice, not grant)')
 # Keep genuinely absent candidates absent; never build a fake empty pack to check a box.
 if found:
  # Link source-compatible base equipment in a separate WM journal, not a duplicated Item grant.
  records=[]
  for x in found.values():
   flag=x['flags']['crichtonis'];uuid=flag['cometBaseSourceUuid'];key=mod+':equipment:'+x['_id']
   records.append({'_id':id(key),'name':x['name'],'ownership':{'default':0},'pages':[{'_id':id(key+':page'),'name':x['name'],'type':'text','text':{'format':1,'content':'<p>'+escape(flag['cometSourceAnchor'])+'</p><p>@UUID['+uuid+']{'+escape(x['name'])+'}</p>'}}],'flags':{'crichtonis':{'cometBaseSourceUuid':uuid,'cometSourceAnchor':flag['cometSourceAnchor']}}})
  put(mod,'equipment-reference','JournalEntry',records,'Source-matched base equipment links')
 else:print(mod,'no exact base equipment item matches; no Item pack added')
 p=root/mod;manifest=json.loads((p/'module.json').read_text());manifest['packs']=[x for x in manifest['packs'] if x['name']!='adventure-items'];(p/'module.json').write_text(json.dumps(manifest,indent=2)+'\n')
 (p/'compendium-source/adventure-items.json').unlink(missing_ok=True);shutil.rmtree(p/'packs/adventure-items',ignore_errors=True)
