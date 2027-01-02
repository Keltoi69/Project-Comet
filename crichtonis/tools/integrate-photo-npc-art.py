"""Install reviewed 3x2 photorealistic contact-sheet cells, preserving previous art files.
A '-' cell is skipped, which enables distinct public/private packages from a shared sheet.
No actor mechanics, authored art or source text are changed.
"""
import argparse,json,re,subprocess
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument("root",type=Path)
p.add_argument("source",choices=["adversaries","companion-creatures","adventure-actors"])
p.add_argument("sheet",type=Path)
p.add_argument("names",nargs=6)
p.add_argument("--source-description",required=True)
args=p.parse_args()
root=args.root.resolve()
prefix="systems/crichtonis" if args.source!="adventure-actors" else "modules/"+root.name
path=root/"compendium-source"/(args.source+".json")
rows=json.loads(path.read_text())
art=root/"assets"/"portraits";art.mkdir(exist_ok=True)
idxfile=art/"generated-art-index.json"
index=json.loads(idxfile.read_text()) if idxfile.exists() else []
w,h=map(int,subprocess.check_output(["magick","identify","-format","%w %h",str(args.sheet)],text=True).split())
assert w%3==0 and h%2==0 and w//3==h//2,(w,h)
new=[]
for i,name in enumerate(args.names):
    if name=="-":continue
    actor=next(x for x in rows if x["name"]==name)
    flags=actor.setdefault("flags",{}).setdefault("crichtonis",{})
    prior=flags.get("cometPortraitArtwork")
    oldimg=actor.get("img","")
    oldtoken=actor.get("prototypeToken",{}).get("texture",{}).get("src","")
    # Refuse authored/custom images: only known generic or explicit generated metadata.
    generic=oldimg.endswith(("/npc.svg","/mystery-man.svg","/creature.svg","/vehicle.svg"))
    # The two core vehicle profiles use existing author/default vehicle icon art;
    # preserve those images and link a separate new actor portrait.
    vehicle=actor.get("type")=="vehicle" and oldimg.startswith("systems/crichtonis/assets/icons/defaults/")
    assert generic or vehicle or (prior and prior.get("kind")=="generated-playtest-placeholder" and prior.get("portrait")==oldimg),(name,oldimg)
    slug=re.sub(r"[^a-z0-9]+","-",name.lower()).strip("-")
    portrait,token=(art/f"{slug}-photo-{kind}.webp" for kind in ("portrait","token"))
    assert not portrait.exists() and not token.exists(),name
    size=w//3
    subprocess.run(["magick",str(args.sheet),"-crop",f"{size-6}x{size-6}+{i%3*size+3}+{i//3*size+3}","+repage","-resize","512x512","-quality","88",str(portrait)],check=True)
    subprocess.run(["magick",str(portrait),"-resize","256x256","-quality","88",str(token)],check=True)
    actor["img"]=f"{prefix}/assets/portraits/{portrait.name}"
    actor.setdefault("prototypeToken",{}).setdefault("texture",{})["src"]=f"{prefix}/assets/portraits/{token.name}"
    meta={"kind":"generated-playtest-placeholder","source":args.source_description,"style":"photorealistic-v3-mutant-reference","portrait":actor["img"],"token":actor["prototypeToken"]["texture"]["src"]}
    if prior:
        assert oldtoken==prior.get("token"),(name,oldtoken,prior)
        meta["previousPortrait"]=oldimg;meta["previousToken"]=oldtoken
    flags["cometPortraitArtwork"]=meta
    new.append({"name":name,"actorId":actor["_id"],**meta})
names={r["actorId"] for r in new}
index=[r for r in index if r["actorId"] not in names]+new
path.write_text(json.dumps(rows,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
idxfile.write_text(json.dumps(index,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
print("Integrated",len(new),args.source)
