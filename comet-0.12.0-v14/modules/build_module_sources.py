"""Private, GM-only source journal candidates; no fabricated actor/map/scene content."""
from pathlib import Path
from zipfile import ZipFile
from lxml import etree as E
from hashlib import sha256
from html import escape
import json,posixpath,re
root=Path(__file__).resolve().parent; v3=root.parent/'publication/v3-working'
ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
W='{'+ns['w']+'}'
def ident(key):return sha256(key.encode()).hexdigest()[:16]
def build(module_id,title,source):
 p=root/module_id;p.mkdir(exist_ok=True)
 (p/'compendium-source').mkdir(exist_ok=True);(p/'packs').mkdir(exist_ok=True);(p/'assets').mkdir(exist_ok=True)
 z=ZipFile(v3/source); tree=E.fromstring(z.read('word/document.xml'));rels=E.fromstring(z.read('word/_rels/document.xml.rels'))
 linked={x.get('Id'):x.get('Target') for x in rels if x.get('TargetMode')!='External'}
 def content(el):
  parts=[]
  for x in el.iter():
   if x.tag==W+'t':parts.append(escape(x.text or ''))
   elif x.tag==W+'tab':parts.append(' ')
   elif x.tag==W+'br':parts.append('<br>')
   elif x.tag=='{'+ns['a']+'}blip':
    rid=x.get('{'+ns['r']+'}embed');target=linked.get(rid)
    if target:
     loc=posixpath.normpath(posixpath.join('word',target)) if not target.startswith('/') else target.lstrip('/')
     if loc in z.namelist():
      name=ident(loc)+Path(loc).suffix; (p/'assets'/name).write_bytes(z.read(loc));parts.append(f'<img src="modules/{module_id}/assets/{name}" alt="Original manuscript illustration">')
  return ''.join(parts)
 def block(el):
  if el.tag==W+'p':
   style=el.xpath('./w:pPr/w:pStyle/@w:val',namespaces=ns)
   st=style[0] if style else '';tag='h'+st[-1] if re.fullmatch('Heading[1-6]',st) else 'p'
   return f'<{tag}>{content(el)}</{tag}>'
  if el.tag==W+'tbl':
   return '<table><tbody>'+''.join('<tr>'+''.join('<td>'+''.join(block(pp) for pp in c if pp.tag in (W+'p',W+'tbl'))+'</td>' for c in row.findall(W+'tc'))+'</tr>' for row in el.findall(W+'tr'))+'</tbody></table>'
  return ''
 entries=[]; bucket=[]; current='Front matter';start=1
 def flush(end):
  if not bucket:return
  anchor=f'{module_id}:{start}:{end}'
  entry_id=ident(anchor);pageid=ident(anchor+':page')
  entries.append({'_id':entry_id,'name':current,'ownership':{'default':0},'pages':[{'_id':pageid,'name':current,'type':'text','text':{'format':1,'content':''.join(bucket)},'ownership':{'default':0},'flags':{'crichtonis':{'sourceWorkingManuscript':source,'sourceBodyStart':start,'sourceBodyEnd':end,'privateDraft':True}}}],'flags':{'crichtonis':{'privateDraft':True,'wmOnly':True,'sourceWorkingManuscript':source}}})
 for i,e in enumerate(tree.find(W+'body'),1):
  if e.tag==W+'p':
   st=e.xpath('./w:pPr/w:pStyle/@w:val',namespaces=ns)
   text=''.join(e.xpath('.//w:t/text()',namespaces=ns)).strip()
   if st and st[0] in ('Heading1','Heading2') and text:
    flush(i-1);bucket=[];current=text[:180];start=i
  if e.tag in (W+'p',W+'tbl'):bucket.append(block(e))
 flush(i)
 (p/'compendium-source'/'source-manuscript.json').write_text(json.dumps(entries,ensure_ascii=False,indent=2))
 manifest={'id':module_id,'title':title+' — Private Development Candidate','description':'WM-only manuscript reference; content reconciliation and live testing pending. Not a released or commercial module.','version':'0.12.0','compatibility':{'minimum':'14'},'relationships':{'systems':[{'id':'crichtonis','type':'system','compatibility':{'minimum':'0.12.0'}}]},'packs':[{'name':'source-manuscript','label':title+' (WM source draft)','path':'packs/source-manuscript','type':'JournalEntry','ownership':{'PLAYER':'NONE','ASSISTANT':'OWNER'}}]}
 (p/'module.json').write_text(json.dumps(manifest,indent=2)+'\n')
 (p/'README.md').write_text('# '+title+' — private 0.12.0 candidate\n\nWM-only source journal pack from the first v3 working manuscript snapshot. Native pack parity is checked separately. No public handouts are exposed. No new gameplay actors, items, scenes, maps, or premium transfers have been authorized here; those require subsequent source conversion and live tests. The base system retains all original content. No cross-module requirement.\n')
 print(module_id,len(entries),'entries',sum(len(x['pages']) for x in entries),'pages',len(list((p/'assets').glob('*'))),'embedded assets')
 z.close()
build('crichtonis-gear-box','Gear Box','crichtonis_gear_box_v3-working.docx')
build('crichtonis-lights-in-the-deep','Lights in the Deep','crichtonis_lights_in_the_deep_adventure_module_v3-working.docx')
build('crichtonis-pit-of-perdition','Pit of Perdition','crichtonis_pit_of_perdition_v3-working.docx')
