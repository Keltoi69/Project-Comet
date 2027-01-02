#!/usr/bin/env python3
"""Apply author-confirmed v3.5 CR5 language without changing numerical bounds or IDs."""
from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
def read(path): return json.loads((root/path).read_text())
def write(path,data): (root/path).write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
path='compendium-source/toiler-affinities.json'
docs=read(path); mature=immature=0
for d in docs:
    s=d['system']; a=s.get('affinity',{})
    if not a.get('parentRecord'): continue
    f=d.setdefault('flags',{}).setdefault('crichtonis',{})
    f['v35DraftLineage']=False
    f['v35AuthorApproved']=True
    if a['currentTier']==0:
        immature+=1
        s['creationSearchable']=False
        s['creationSearchableScope']='gmReferenceOnly'
        if 'NPC-only' not in s['description']: s['description']+='<p><strong>NPC-only:</strong> Player characters may not start immature. WasteMaster confirms maturity without a purchase or award.</p>'
        s['notes']='NPC-only; no player-character creation choice. '+a['advancementNotes']
    else:
        mature+=1
        s['description']=s['description'].replace('CR5 proposed limits:','Core v3.5 canonical limits:')
        s['notes']='One manifestation only; shared daily uses. CR5 limits are author-approved canon.'
assert (mature,immature)==(81,27)
write(path,docs)
path='compendium-source/augmentations.json'
docs=read(path)
for d in docs:
    if d.get('flags',{}).get('crichtonis',{}).get('v35UpgradeApproved'):
        s=d['system']
        for k in ('description','notes'):
            if isinstance(s.get(k),str): s[k]=s[k].replace('Provisional','Author-approved')
write(path,docs)
manifest=read('system.json')
manifest.update(version='0.12.55',description='Crichtonis — author-approved Core v3.5 functionality playtest for Foundry VTT 14.371 (generated artwork deferred).',download='https://github.com/Keltoi69/Project-Comet/releases/download/v0.12.55/crichtonis-0.12.55.zip')
write('system.json',manifest)
p=root/'docs/Crichtonis_v3.5_Canon_Repair_Text_0.12.54.md'
if p.exists():
    text=p.read_text().replace('Canon repairs and proposed CR5 limits','Approved canon repairs and CR5 limits').replace('Proposed CR5 source-specific limits (author review)','Approved CR5 source-specific limits').replace('The following are draft bounds','The following are author-approved bounds').replace('An immature Toiler','An immature NPC Toiler').replace('* Immature Toilers:','* Immature Toilers (NPC-only; player characters begin mature):')
    (root/'docs/Crichtonis_v3.5_Canon_Repair_Text_0.12.55.md').write_text(text)
print('Author-approved canon verified: 81 mature profiles; 27 immature NPC-only profiles.')
