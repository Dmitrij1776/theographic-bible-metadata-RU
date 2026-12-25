"""Unique entity counts derived from current verse links, preserving source counters."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ('linkedPeopleCount', 'linkedPlacesCount')
TABLES = ('Books', 'Chapters')

def read_csv(root, name):
    with (root / f'CSV/{name}.csv').open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)

def read_json(root, name):
    return json.loads((root / f'json/{name}.json').read_text(encoding='utf-8'))

def process(root=ROOT, write=False):
    _, verses = read_csv(root, 'Verses')
    json_verses = read_json(root, 'verses')
    assert len(verses) == len(json_verses) == 31102
    ids = {k:{r['id']:r['fields']['slug'] for r in read_json(root,k)} for k in ('people','places')}
    aggregates = {t:defaultdict(lambda: [set(),set(),set()]) for t in TABLES}
    for v, j in zip(verses, json_verses, strict=True):
        f=j['fields']
        assert v['osisRef']==f['osisRef']
        for t, key in [('Books',v['book']),('Chapters',v['chapter'])]:
            ag=aggregates[t][key]; ag[2].add(j['id'])
            for i,k in enumerate(('people','places')):
                slugs = set(filter(None,v[k].split(',')))
                assert slugs == {ids[k][x] for x in f.get(k,[])}
                assert len(slugs)==int(v[k+'Count'])==f[k+'Count']
                ag[i].update(slugs)
    for t,col in [('Books','osisName'),('Chapters','osisRef')]:
        cols,rows=read_csv(root,t)
        data=read_json(root,t.lower())
        assert len(rows)==len(data)==len(aggregates[t])=={'Books':66,'Chapters':1189}[t]
        for row,obj in zip(rows,data,strict=True):
            f=obj['fields']; ref=row[col]
            assert ref == f[col]
            ag=aggregates[t][ref]
            assert set(f['verses'])==ag[2] and len(f['verses'])==len(ag[2])
            for i,k in enumerate(FIELDS):
                value=len(ag[i])
                if write: row[k]=str(value); f[k]=value
                else: assert int(row[k]) == f[k] == value, (ref,k)
        if write:
            for field in FIELDS:
                if field not in cols: cols.append(field)
            with (root/f'CSV/{t}.csv').open('w',encoding='utf-8-sig',newline='') as fout:
                writer=csv.DictWriter(fout,cols,lineterminator='\n'); writer.writeheader(); writer.writerows(rows)
            (root/f'json/{t.lower()}.json').write_text(json.dumps(data,ensure_ascii=False,indent=4)+'\n',encoding='utf-8')
        print(t,len(rows),'unique linked entity counts')
    return aggregates

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true',help='recompute aggregate fields')
    args=parser.parse_args()
    process(write=args.write)
