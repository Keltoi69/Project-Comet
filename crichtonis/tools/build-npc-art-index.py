"""Integrate reviewed contact sheets without modifying their originals.

Input cells are listed explicitly in row-major order, matching the actual reviewed
sheet. This is a packaging utility, not an image generator. Requires ImageMagick.
Run only with the exact reviewed originals; existing authored art is not overwritten.
"""
import argparse, json, re, subprocess
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument("root",type=Path)
parser.add_argument("sheet",type=Path)
parser.add_argument("names",nargs=6)
parser.add_argument("--private",action="store_true")
args=parser.parse_args()
root=args.root.resolve()
prefix=("modules/"+root.name) if args.private else "systems/crichtonis"
art=root/"assets"/"portraits"
art.mkdir(exist_ok=True)
w,h=map(int,subprocess.check_output(["magick","identify","-format","%w %h",str(args.sheet)],text=True).split())
assert w%3==0 and h%2==0 and w//3==h//2, (w,h)
source=root/"compendium-source"/("adventure-actors.json" if args.private else "adversaries.json")
rows=json.loads(source.read_text())
index=[]
for i,name in enumerate(args.names):
    actor=next(x for x in rows if x["name"]==name)
    assert actor.get("img","").endswith(("/npc.svg","/mystery-man.svg")), (name,actor.get("img"))
    slug=re.sub(r"[^a-z0-9]+","-",name.lower()).strip("-")
    portrait,token=(art/f"{slug}-{kind}.webp" for kind in ("portrait","token"))
    assert not portrait.exists() and not token.exists()
    size=w//3
    subprocess.run(["magick",str(args.sheet),"-crop",f"{size-4}x{size-4}+{(i%3)*size+2}+{(i//3)*size+2}","+repage","-resize","512x512","-quality","86",str(portrait)],check=True)
    subprocess.run(["magick",str(portrait),"-resize","256x256","-quality","88",str(token)],check=True)
    actor["img"]=f"{prefix}/assets/portraits/{portrait.name}"
    actor.setdefault("prototypeToken",{}).setdefault("texture",{})["src"]=f"{prefix}/assets/portraits/{token.name}"
    art_meta={"kind":"generated-playtest-placeholder","source": "Lights in the Deep v3 manuscript portrait directions" if args.private else "core v3 adversary biography","portrait":actor["img"],"token":actor["prototypeToken"]["texture"]["src"]}
    actor.setdefault("flags",{}).setdefault("crichtonis",{})["cometPortraitArtwork"]=art_meta
    index.append({"name":name,"actorId":actor["_id"],**art_meta})
source.write_text(json.dumps(rows,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
if not args.private:
    templates=root/"compendium-source"/"wm-adversary-templates.json"
    t=json.loads(templates.read_text())
    for actor in rows:
        meta=actor.get("flags",{}).get("crichtonis",{}).get("cometPortraitArtwork")
        if not meta: continue
        for rec in t:
            if rec["name"]=="Template — "+actor["name"]:
                rec["img"]=meta["portrait"]
                rec.setdefault("prototypeToken",{}).setdefault("texture",{})["src"]=meta["token"]
                rec.setdefault("flags",{}).setdefault("crichtonis",{})["cometPortraitArtwork"]=meta
    templates.write_text(json.dumps(t,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
index_path=art/"generated-art-index.json"
old=json.loads(index_path.read_text()) if index_path.exists() else []
index_path.write_text(json.dumps(old+index,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
print("Linked",len(index),"generated placeholders in",source)
