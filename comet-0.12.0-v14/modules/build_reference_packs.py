"""Build source-marked WM reference records without inventing gameplay data or moving base entitlements."""
from pathlib import Path
from docx import Document
from html import escape
from hashlib import sha256
import json
root=Path(__file__).resolve().parent; v3=root.parent/'publication/v3-layout-working'
configs=[
 ('crichtonis-gear-box','gear_box','catalog','Gear Box — Appendix K catalog',list(range(44,50))),
 ('crichtonis-lights-in-the-deep','lights_in','encounter-reference','Lights in the Deep — encounter reference',[45,49]),
 ('crichtonis-pit-of-perdition','pit_of','encounter-reference','Pit of Perdition — encounter reference',[11,74,75,76,77,78,79,80,81])]
def ident(s):return sha256(s.encode()).hexdigest()[:16]
for mod,needle,pack,label,tableids in configs:
 f=next(v3.glob('*'+needle+'*'));d=Document(f);p=root/mod;rows=[]
 for tid in tableids:
  table=d.tables[tid];header=[c.text for c in table.rows[0].cells]
  for rid,row in enumerate(table.rows[1:],1):
   vals=[c.text for c in row.cells];anchor=f'{mod}:{pack}:T{tid+1}:R{rid+1}';name=vals[0].strip() if mod=='crichtonis-gear-box' or tid not in range(76,81) else f'NPC profile — table {tid+1}'
   name=name or f'Table {tid+1}, row {rid+1}'
   body='<table><tbody>'+''.join(f'<tr><th>{escape(k)}</th><td>{escape(v).replace(chr(10),"<br>")}</td></tr>' for k,v in zip(header,vals))+'</tbody></table>'
   body+=f'<p>Source: {escape(f.name)}, table {tid+1}, row {rid+1}. Reference only; WM adjudicates according to approved rules.</p>'
   rows.append({'_id':ident(anchor),'name':name,'ownership':{'default':0},'pages':[{'_id':ident(anchor+':page'),'name':name,'type':'text','text':{'format':1,'content':body},'ownership':{'default':0}}],'flags':{'crichtonis':{'sourceWorkingManuscript':f.name,'table':tid+1,'row':rid+1,'privateDraft':True,'referenceOnly':True}}})
 (p/'compendium-source'/f'{pack}.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
 manifest=json.loads((p/'module.json').read_text());manifest['packs']=[x for x in manifest['packs'] if x['name']!=pack]+[{'name':pack,'label':label,'path':'packs/'+pack,'type':'JournalEntry','ownership':{'PLAYER':'NONE','ASSISTANT':'OWNER'}}]
 (p/'module.json').write_text(json.dumps(manifest,indent=2)+'\n')
 print(mod,pack,len(rows))
