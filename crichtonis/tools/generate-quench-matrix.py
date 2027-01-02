"""Generate expected identities from current checked source; never changes source records."""
from pathlib import Path
import json
base=Path(__file__).resolve().parent.parent
m=json.loads((base/'system.json').read_text())
out={'actorTypes':list(m['documentTypes']['Actor']),'itemTypes':list(m['documentTypes']['Item']),'journalTypes':list(m['documentTypes']['JournalEntryPage']),'packages':{}}
for p in [base,*sorted((base.parent/'modules').glob('crichtonis-*'))]:
 if not p.is_dir():continue
 manifest=json.loads((p/('system.json' if p==base else 'module.json')).read_text())
 packs=[]
 for row in manifest['packs']:
  path=p/'compendium-source'/(row['name'].removeprefix('crichtonis-')+'.json')
  docs=json.loads(path.read_text())
  embedded={}
  for d in docs:
   e={k:[r['_id'] for r in d[k]] for k in ('items','effects','pages','tokens','notes') if isinstance(d.get(k),list) and d[k] and all(isinstance(r,dict) and '_id' in r for r in d[k])}
   if e: embedded[d['_id']]=e
  packs.append(dict(key=manifest['id']+'.'+row['name'],type=row['type'],ids=[d['_id'] for d in docs],embedded=embedded,ownership=row.get('ownership',{})))
 out['packages'][manifest['id']]=packs
target=base/'module/tests/quench-expected.mjs'
text='// Source identities for private development test matrix. Regenerate when source records change.\nexport const EXPECTED='+json.dumps(out,separators=(',',':'))+';\n'
import sys
if '--verify' in sys.argv:
 assert target.read_text()==text, 'Quench identities are stale; regenerate from reviewed sources.'
else: target.write_text(text)
print('Matrix:',sum(len(p) for p in out['packages'].values()),'packs;',sum(len(p['ids']) for q in out['packages'].values() for p in q),'primary source IDs')
