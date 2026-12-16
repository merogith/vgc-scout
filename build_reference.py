"""Extract numerical inputs from Pokémon Showdown data under SHOWDOWN-LICENSE.txt.
Run with paths to pokedex.ts and moves.ts. No executable simulator code is imported.
"""
from pathlib import Path
import json
import re
import sys


def blocks(path):
    return re.findall(r'^\t"?([a-z0-9]+)"?: \{(.*?)^\t\},',Path(path).read_text(encoding="utf-8"),re.M|re.S)


def main(dex_file,move_file):
    species={}
    for key,body in blocks(dex_file):
        stats=re.search(r'baseStats: \{(.*?)\}',body)
        name=re.search(r'name: "(.*?)"',body)
        if name and stats:
            values=[int(n) for n in re.findall(r': (\d+)',stats[1])]
            if len(values)==6:
                species[name[1]]=values
    moves={}
    for key,body in blocks(move_file):
        fields=dict(re.findall(r'^\t\t(\w+): "?([A-Za-z0-9-]+)"?,',body,re.M))
        if not {"category","accuracy","type","priority","basePower","target"}<=fields.keys():
            continue
        accuracy=100 if fields["accuracy"]=="true" else int(fields["accuracy"])
        moves[key]=[fields["type"],fields["category"],int(fields["basePower"]),accuracy,
                    int(fields["priority"]),int(fields["target"] in ("allAdjacentFoes","allAdjacent"))]
    print(len(species),"stat rows and",len(moves),"move rows")
    Path(__file__).with_name('reference.json').write_bytes((json.dumps(
        dict(stats=species,moves=moves),ensure_ascii=False,separators=(',',':'))+'\n').encode())


if __name__=='__main__':
    main(*sys.argv[1:])
