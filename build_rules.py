"""Build the offline M-D reference using data only. See README for attribution."""
import json
import re
from pathlib import Path
from urllib.request import urlopen

PIN = "71f3f3178ae50583272f9686a29c6c3a877f3e6f"
SOURCE = f"https://raw.githubusercontent.com/smogon/pokemon-showdown/{PIN}/data/"
OFFICIAL = "https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/en/"

def key(text):
    return re.sub("[^a-z0-9]", "", text.lower())

def build(folder):
    folder.mkdir(exist_ok=True,parents=True)
    def get(file, url):
        path=folder/file
        if not path.exists():
            path.write_bytes(urlopen(url,timeout=25).read())
        return path
    def ts(file):
        raw=get(file.replace("/","-"),SOURCE+file+".ts").read_text(encoding="utf-8")
        return dict(re.findall(r'^\t(\w+): \{\n(.*?)^\t\},',raw,re.M|re.S))
    def html(file):
        return get(file,OFFICIAL+file).read_text(encoding="utf-8")
    dex=ts("pokedex")
    learn=ts("mods/champions/learnsets")
    items=sorted(key(x) for x in re.findall(r'<p>・(.*?)</p>',html("item.html")))
    forms={}
    defaults={}
    moves=ts("moves")
    for code, name in re.findall(r'\["([\d-]+)",\d,"([^"]+)"\]',html('pokemon.html')):
        n=key(name.split(" (")[0])
        suffix=key(name[len(name.split(" (")[0]):])
        regions={"alolanform":"alola","hisuianform":"hisui","galarianform":"galar"}
        form=regions.get(suffix,{"male":"","female":"f","battlebond":"bond","ampedform":"",
            "lowkeyform":"lowkey","mediumvariety":"","jumbovariety":"super","middayform":"","curlyform":""}.get(suffix,
            suffix.replace("rotom","").replace("form","").replace("variety","").replace("breed","").replace("paldean","paldea")))
        ident=n+form
        if n=="floette": ident="floetteeternal"
        if ident not in dex:
            raise ValueError((code,name,ident))
        body=dex[ident]
        abilities=re.search(r'abilities: \{(.*?)\}',body)[1]
        skills=sorted(key(a) for a in re.findall(r'"([^"]+)"',abilities))
        attacks=sorted(re.findall(r'^\t\t\t(\w+): \[',learn.get(ident) or learn.get(n,""),re.M))
        if not attacks:
            raise ValueError(('missing learnset',ident))
        forms[ident]=[skills,attacks]
        # A provisional legal starting point when a locked species has no examples.
        types=re.findall(r'"([^"]+)"', re.search(r'types: \[(.*?)\]',body)[1])
        stats=[int(x) for x in re.findall(r': (\d+)',re.search(r'baseStats: \{(.*?)\}',body)[1])]
        def rank(move):
            fields=moves[move]
            stab=any('type: "'+t+'"' in fields for t in types)
            special='category: "Special"' in fields
            power=int(re.search(r'basePower: (\d+)',fields)[1])
            return (power>0,stab,special==(stats[3]>stats[1]),min(95,power))
        ordered=sorted(attacks,key=rank,reverse=True)
        picks=["protect"] if "protect" in ordered else []
        seen=set()
        for move in ordered:
            if move in picks:continue
            kind=re.search(r'type: "(.*?)"',moves[move])[1]
            if kind not in seen:
                picks.append(move)
                seen.add(kind)
        picks.extend(m for m in ordered if m not in picks)
        defaults[ident]=[re.findall(r'"([^"]+)"',abilities)[0],
                         [re.search(r'name: "(.*?)"',moves[m])[1] for m in picks[:4]]]
    if "greninjabond" in forms:
        forms["greninja"][0].append("battlebond")
    megas={}
    for ident,body in dex.items():
        required=re.search(r'requiredItem: "(.*?)"',body)
        if "mega" not in ident or not required or key(required[1]) not in items:
            continue
        name=re.search(r'name: "(.*?)"',body)[1]
        species=key(re.search(r'baseSpecies: "(.*?)"',body)[1])
        ability=key(re.search(r'abilities: \{.*?"(.*?)"',body)[1])
        megas[key(required[1])]=[species,name,ability]
    powers={}
    for ident,body in ts("mods/champions/moves").items():
        power=re.search(r'^\t\tbasePower: (\d+)',body,re.M)
        if power:powers[ident]=int(power[1])
    if len(forms)<210 or len(items)<100 or len(megas)<40:
        raise ValueError("Incomplete rules reference")
    return dict(forms=forms,items=items,megas=megas,powers=powers,defaults=defaults)

if __name__=="__main__":
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        data=build(Path(tmp))
    Path(__file__).with_name("regulation.json").write_text(json.dumps(data,separators=(',',':'),sort_keys=True)+"\n",encoding="utf-8")
