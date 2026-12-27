"""Build four independent local-install archives, and a private GitHub staging archive."""
import pathlib,zipfile,json,hashlib
root=pathlib.Path(__file__).resolve().parent
out=root/'dist';out.mkdir(exist_ok=True)
sys=root/'crichtonis'
packages=[sys,*sorted((root/'modules').glob('crichtonis-*'))]
runtime_dirs={'assets','data','lang','module','styles','templates','packs','compendium-source','import-templates'}
source_dirs=runtime_dirs|{'tools','cypress','docs','examples'}
runtime_root={'crichtonis.mjs','system.json','module.json','README.md','THIRD_PARTY_CREDITS.md','README_IMPORT.md'}
source_root=runtime_root|{'package.json','cypress.config.cjs','V14_COMPATIBILITY.md'}
def candidates(p,source=False):
    for f in sorted(p.rglob('*')):
        if not f.is_file():continue
        r=f.relative_to(p)
        if any(x in ('.git','.DS_Store','node_modules','__pycache__','LOCK','LOG','LOG.old') or x.startswith('.comet-packs-') for x in r.parts):continue
        if len(r.parts)==1 and r.name in (source_root if source else runtime_root):yield f,r
        elif len(r.parts)>1 and r.parts[0] in (source_dirs if source else runtime_dirs):yield f,r
def write_zip(dest,entries):
    with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for f,n in entries:z.write(f,str(n))
    with zipfile.ZipFile(dest) as z:
        assert z.testzip() is None
        names=z.namelist(); assert len(names)==len(set(names))
        assert not any('..' in pathlib.PurePosixPath(n).parts or n.startswith('/') for n in names)
    return len(names)
checks=[]
for p in packages:
    manifest='system.json' if p==sys else 'module.json'
    d=json.loads((p/manifest).read_text())
    assert p.name==d['id']
    name=p.name+'-0.12.0-fvtt14.371-private.zip';dest=out/name
    num=write_zip(dest,((f,pathlib.Path(p.name)/r) for f,r in candidates(p)))
    with zipfile.ZipFile(dest) as z:
        assert str(pathlib.Path(p.name)/manifest) in z.namelist()
        for pack in d['packs']:assert str(pathlib.Path(p.name)/pack['path']/'CURRENT') in z.namelist()
    checks.append({'file':name,'bytes':dest.stat().st_size,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'entries':num,'packs':len(d['packs'])})
(root/'evidence'/'install-archive-checks.json').write_text(json.dumps(checks,indent=2)+'\n')
# GitHub source (private staging, not a release). Include source and distributables.
entries=[]
for p in packages:
    rel=p.relative_to(root)
    entries.extend((f,rel/r) for f,r in candidates(p,True))
for f in sorted((root/'modules').glob('*')):
    if f.is_file():entries.append((f,f.relative_to(root)))
for f in sorted((root/'evidence').glob('*')):
    if f.is_file():entries.append((f,f.relative_to(root)))
for f in [root/'README.md',root/'normalize_document_ids.py',root/'build_distributions.py',root/'.gitignore']:
    entries.append((f,f.relative_to(root)))
for record in checks:
    f=out/record['file'];entries.append((f,f.relative_to(root)))
if (root/'Comet - Foundry 14.371 Compatibility Review.md').is_file():
    f=root/'Comet - Foundry 14.371 Compatibility Review.md';entries.append((f,f.relative_to(root)))
dest=out/'Project-Comet-0.12.0-fvtt14.371-private-source.zip'
num=write_zip(dest,entries)
print(json.dumps(checks,indent=2))
print('Private source bundle:',dest.stat().st_size,'bytes;',num,'entries;',hashlib.sha256(dest.read_bytes()).hexdigest())
