#!/usr/bin/env python3
"""Materialize reviewed Easton translation, only on the exact verified original files."""
import collections,csv,gzip,hashlib,json,re,sys
from pathlib import Path
csv.field_size_limit(sys.maxsize)
root=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
payload=Path(sys.argv[2] if len(sys.argv)>2 else 'etl/easton-import.json.gz')
data=json.loads(gzip.decompress(payload.read_bytes()))
for p,digest in data['base_sha256'].items():
    assert hashlib.sha256((root/p).read_bytes()).hexdigest()==digest, p
def read_json(p):return json.loads((root/p).read_text(encoding='utf-8'))
def write_json(p,value):(root/p).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def read_csv(p):
    with (root/p).open(encoding='utf-8-sig',newline='') as f:
        r=csv.DictReader(f);return r.fieldnames,list(r)
def write_csv(p,cols,rows):
    with (root/p).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=cols);w.writeheader();w.writerows(rows)
tr=data['translations'];assert len(tr)==6519 and sum(bool(s) for s in tr.values())==6360 and all(not re.search('[ёЁ]',s) for s in tr.values())
for table in ['easton','people','places']:
    jp=f'json/{table}.json';cp=f'CSV/{table.capitalize()}.csv'
    entries=read_json(jp);columns,rows=read_csv(cp)
    assert len(entries)==len(rows)
    linked=0;legacy=0
    for item,row in zip(entries,rows,strict=True):
        f=item['fields'];sid=item['id']
        if table=='easton':
            assert row['termID']==f['termID'] and row['dictLookup']==f['dictLookup'] and row['dictText']==f.get('dictText','')
            val=tr[sid]
            if val or 'dictText' in f:f['dictText']=val
            row['dictText']=val
        else:
            assert row['slug']==f['slug']
            if f.get('eastons'):
                assert len(f['eastons'])==1 and len(f['dictText'])==1 and row['dictText']==f['dictText'][0]
                val=tr[f['eastons'][0]];f['dictText']=[val];row['dictText']=val;linked+=1
            if sid in data['legacy_updates']:
                assert f.get('dictionaryText')
                f['dictionaryText']=data['legacy_updates'][sid];legacy+=1
    write_json(jp,entries);write_csv(cp,columns,rows)
    print(table,len(entries),linked,legacy)
# permanent review logs, original workbook not published
notes=[{'id':k,'note':v} for k,v in data['notes'].items()]
for path,rows in [('data-quality/easton-editorial-notes.csv',notes),('data-quality/easton-link-review.csv',data['link_review']),('data-quality/easton-legacy-review.csv',data['legacy_review'])]:
    assert rows
    write_csv(path,list(rows[0]),rows)
print('notes',len(notes),'link_review',len(data['link_review']),'legacy_review',len(data['legacy_review']))
p=root/'readme.md'
s=p.read_text(encoding='utf-8')
old='**Справочные статьи, исторический журнал и словарь Истона проходят редакторскую проверку.**'
assert s.count(old)==1
s=s.replace(old,'**Русский словарь Истона обновлен:** 6 360 непустых текстов из 6 519 записей; 159 исходных записей без текста сохранены пустыми. Все связанные поля `dictText` обновлены. [Редакторские примечания](data-quality/easton-editorial-notes.csv), [проверка ссылок](data-quality/easton-link-review.csv) и [проверка прежних словарных копий](data-quality/easton-legacy-review.csv). Для карточки используйте связанное поле `dictText` прежде независимого прежнего `dictionaryText`. Справочные статьи и исторический журнал продолжают редакторскую проверку.')
p.write_text(s,encoding='utf-8')
