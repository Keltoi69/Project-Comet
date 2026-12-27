"""Private-package-only deterministic ID normalization; never run on live world data."""
import pathlib,json,re,hashlib,collections
root=pathlib.Path(__file__).resolve().parent
sources=list((root/'crichtonis'/'compendium-source').glob('*.json'))+list((root/'modules').glob('*/compendium-source/*.json'))
valid=re.compile(r'^[A-Za-z0-9]{16}$')
ids=set();rows=[]
def docs(d, parent=''):
    if isinstance(d,dict):
        if '_id' in d and isinstance(d['_id'],str):
            yield d,parent
            parent=parent+'/'+d['_id']
        for k in ('items','effects','pages','regions','tokens','levels','walls','drawings','sounds','lights','tiles','notes','behaviors'):
            for child in d.get(k,[]) or []:
                if isinstance(child,dict):yield from docs(child,parent)
for p in sources:
    for record in json.loads(p.read_text()):
        for d,parent in docs(record):
            ids.add(d['_id'])
            if not valid.fullmatch(d['_id']):rows.append({'source':str(p.relative_to(root)),'parent':parent,'name':d.get('name'),'old':d['_id']})
if not rows:
    print("No nonstandard IDs found; existing alias ledger preserved.")
    raise SystemExit(0)
mapping={}
for old in sorted({r['old'] for r in rows}):
    new=hashlib.sha256(('crichtonis-v14-id:'+old).encode()).hexdigest()[:16]
    assert new not in ids and new not in mapping.values()
    mapping[old]=new
for r in rows:r['new']=mapping[r['old']]
# Rewrite exact ID tokens and linked UUID components; don't touch prose, original manuscripts,
# UUID prefixes, document names or values which merely include an old ID as a substring.
pattern=re.compile(r'(?<![A-Za-z0-9_-])(?:'+'|'.join(map(re.escape,sorted(mapping,key=len,reverse=True)))+r')(?![A-Za-z0-9_-])')
changed=[]
for p in [*(root/'crichtonis').rglob('*'),*(root/'modules').rglob('*')]:
    if not p.is_file() or 'packs' in p.parts or p.suffix not in {'.json','.mjs','.hbs','.js','.py','.csv'}:continue
    txt=p.read_text()
    converted=pattern.sub(lambda m:mapping[m.group()],txt)
    if txt!=converted:p.write_text(converted);changed.append(str(p.relative_to(root)))
# Add legacy alias flags to documents; leave names, system details and canonical text unchanged.
by_src=collections.defaultdict(list)
for r in rows:by_src[r['source']].append(r)
reverse={v:k for k,v in mapping.items()}
for source in by_src:
    p=root/source; d=json.loads(p.read_text())
    for record in d:
        for doc,parent in docs(record):
            if doc['_id'] in reverse:
                doc.setdefault('flags',{}).setdefault('crichtonis',{})['legacyCompendiumId']=reverse[doc['_id']]
    p.write_text(json.dumps(d,indent=2,ensure_ascii=False)+'\n')
(root/'evidence'/'legacy-compendium-id-map.json').write_text(json.dumps({'record_count':len(rows),'unique_legacy_ids':len(mapping),'records':rows,'reference_files_updated':changed},indent=2)+'\n')
print('ID aliases:',len(rows),'unique',len(mapping),'changed files',len(changed))
