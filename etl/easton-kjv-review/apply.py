#!/usr/bin/env python3
"""Editorial adaptation: remove endorsements of RV/LXX over KJV, retain variant readings."""
import json,csv,hashlib,sys
from pathlib import Path
root=Path(sys.argv[1] if len(sys.argv)>1 else '.')
ops=json.loads(Path(__file__).with_name('edits.json').read_text())
tables={n:json.loads((root/'json'/f'{n}.json').read_text()) for n in ('easton','people','places')}
by={r['id']:r['fields'] for r in tables['easton']}
old={r['id']:r['fields'].get('dictText','') for r in tables['easton']}
for id,title,before,after in ops:
    f=by[id]
    assert f['termLabel']==title
    assert f['dictText'].count(before)==1,(id,before)
    f['dictText']=f['dictText'].replace(before,after,1)
changes={i:(t,by[i]['dictText']) for i,t in old.items() if t!=by[i].get('dictText','')}
assert len(changes)==114 and all(x[0] and x[1] for x in changes.values())
lookup={}
for before,after in changes.values():
    assert before not in lookup or lookup[before]==after
    lookup[before]=after
changed={'easton':len(changes)}
for name in ['people','places']:
    changed[name]=0
    for r in tables[name]:
        f=r['fields']; t=f.get('dictText')
        if t:
            updated=[lookup.get(s,s) for s in t]
            if t!=updated:
                f['dictText']=updated; changed[name]+=1
        if f.get('dictionaryText') in lookup:
            f['dictionaryText']=lookup[f['dictionaryText']]
assert changed=={'easton':114,'people':14,'places':10},changed
for name,rows in tables.items():
    path=root/'CSV'/f'{name.title()}.csv'
    with path.open(encoding='utf-8-sig',newline='') as stream:
        reader=csv.DictReader(stream); fields=reader.fieldnames; csvrows=list(reader)
    assert len(rows)==len(csvrows)
    count=0
    for rr,r in zip(csvrows,rows,strict=True):
        f=r['fields']
        if name=='easton':
            assert rr['termID']==f['termID']
            before=old[r['id']]
            assert rr['dictText']==before,(r['id'],'CSV/JSON old')
            after=f.get('dictText','')
        else:
            assert rr['slug']==f['slug']
            vals=f.get('dictText') or []
            assert len(vals)<=1
            after=vals[0] if vals else ''
            assert rr['dictText']==after or lookup.get(rr['dictText'])==after,(name,r['id'])
        if rr['dictText']!=after:rr['dictText']=after;count+=1
    assert count==changed[name],(name,count)
    with path.open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=fields);writer.writeheader();writer.writerows(csvrows)
    (root/'json'/f'{name}.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
audit=root/'data-quality'/'easton-kjv-editorial-review.csv'
audit.parent.mkdir(exist_ok=True)
with audit.open('w',encoding='utf-8-sig',newline='') as stream:
    writer=csv.writer(stream);writer.writerow(['ID','Заголовок','Удаленный или измененный фрагмент','Редакция'])
    writer.writerows(ops)
print(changed)
