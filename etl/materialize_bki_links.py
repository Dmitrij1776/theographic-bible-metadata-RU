import csv,json,sys,collections,shutil,re,tempfile,os
from pathlib import Path
src=Path(__file__).resolve().parents[1]
work=tempfile.TemporaryDirectory(prefix='bki-links-')
out=Path(work.name)
(out/'json').mkdir()
(out/'CSV').mkdir()
sys.path.insert(0,str(src/'etl'))
from bki_link_overrides import apply,apply_json,read_rules,split
def read(n):
 with (src/f'CSV/{n}.csv').open(encoding='utf-8-sig',newline='') as f:
  r=csv.DictReader(f);return r.fieldnames,list(r)
def write(n,cols,rows,quote=csv.QUOTE_MINIMAL):
 with (out/f'CSV/{n}.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=cols,lineterminator='\n',quoting=quote);w.writeheader();w.writerows(rows)
def jread(n):return json.load(open(src/f'json/{n}.json'))
def jwrite(n,rows,compact=False):
 (out/f'json/{n}.json').write_text(json.dumps(rows,ensure_ascii=False,**({'separators':(',',':')} if compact else {'indent':4}))+'\n')
vf,v=read('Verses');pf,p=read('People');lf,l=read('Places')
vj,pj,lj=map(jread,['verses','people','places'])
rules=read_rules()
base_v={r['osisRef']:{k:split(r[k]) for k in ['people','places']} for r in v}
if all(r['sourceSlug'] not in base_v[r['osisRef']][r['sourceType']] and (not r['targetSlug'] or r['targetSlug'] in base_v[r['osisRef']][r['targetType']]) for r in rules):
 print('Все 42 исправления уже применены.');sys.exit(0)
assert all(r['sourceSlug'] in base_v[r['osisRef']][r['sourceType']] for r in rules), 'Неполное или измененное исходное состояние; не перезаписывать.'
vmap={r['osisRef']:r['id'] for r in ({'osisRef':x['fields']['osisRef'],'id':x['id']} for x in vj)}
entities={kind:{r['slug']:r for r in rows} for kind,rows in [('people',p),('places',l)]}
old_json={kind:{r['fields']['slug']:r for r in rows} for kind,rows in [('people',pj),('places',lj)]}
# Only the explicit rule source/target entities will change their backlinks.
touched={(r['sourceType'],r['sourceSlug']) for r in rules}|{(r['targetType'],r['targetSlug']) for r in rules if r['targetSlug']}
apply(v,p,l,rules);apply_json(vj,pj,lj,rules)
for kind,slug in touched:
 row=entities[kind][slug];f=old_json[kind][slug]['fields']
 ids=[vmap[ref] for ref in split(row['verses'])]
 if ids:f['verses']=ids
 else:f.pop('verses',None)
 f['verseCount']=len(ids)
# Explicitly disproven alternate names from the original audit, no speculative merging.
for slug,bad in {'sennacherib_2489':['Саргон'],'merab_2001':['Михала'],'jethro_2431':['Деуил'],'abiel_23':['Нер'],'eleasah_1061':['Ешек']}.items():
 f=old_json['people'][slug]['fields'];row=entities['people'][slug]
 old=f.get('alsoCalled','')
 vals=[t.strip() for t in old.split(',') if t.strip() and t.strip() not in bad]
 assert len(vals)<len([t for t in old.split(',') if t.strip()]),(slug,old)
 new=', '.join(vals)
 if new:f['alsoCalled']=new
 else:f.pop('alsoCalled',None)
 row['alsoCalled']=new
 assert str(f.get('alsoCalled',''))==row['alsoCalled']
# Keep existing numeric IDs and replace only explicitly tagged words in affected verses.
seq={r['osisRef']:i+1 for i,r in enumerate(v)}
by=collections.defaultdict(list)
for r in rules:by[seq[r['osisRef']]].append(r)
ID={'people':'PersonID','places':'PlaceID'}
def id_for(kind,slug):
  col=ID[kind]; return entities[kind][slug][col[0].lower()+col[1:]]
changes=0
with (src/'CSV/WordIndex.csv').open(encoding='utf-8-sig',newline='') as fi,(out/'CSV/WordIndex.csv').open('w',encoding='utf-8-sig',newline='') as fo:
 reader=csv.DictReader(fi);writer=csv.DictWriter(fo,reader.fieldnames,lineterminator='\n',quoting=csv.QUOTE_ALL);writer.writeheader()
 for row in reader:
  assert not row['Word'] and not row['Punc']
  for r in by.get(int(row['VerseID']),[]):
   kind,slug=r['sourceType'],r['sourceSlug'];col=ID[kind]
   if row[col]!=id_for(kind,slug):continue
   row[col]='0'
   if r['targetSlug']:
    k,s=r['targetType'],r['targetSlug'];tc=ID[k];tid=id_for(k,s)
    assert row[tc] in ('0',tid),(r,row)
    row[tc]=tid
   changes+=1
  writer.writerow(row)
assert changes==39,changes
write('Verses',vf,v);write('People',pf,p);write('Places',lf,l)
jwrite('verses',vj);jwrite('people',pj);jwrite('places',lj)
# Verify core CSV/JSON exact agreement and no stale inverse references.
ljm={k:{i['id']:i['fields']['slug'] for i in rows} for k,rows in [('people',pj),('places',lj)]}
for row,x in zip(v,vj,strict=True):
 f=x['fields'];assert all(row[k]==f[k]=='' for k in ('verseText','richText','mdText','bkiMarkup'))
 for k in ['people','places']:assert split(row[k])==[ljm[k][i] for i in f.get(k,[])] and int(row[k+'Count'])==f[k+'Count']
index={r['osisRef']:r for r in v}
for k,s in touched:
 row=entities[k][s];f=old_json[k][s]['fields'];refs=[r['osisRef'] for r in v if s in split(r[k])]
 assert refs==split(row['verses']) and [vmap[x] for x in refs]==f.get('verses',[]) and len(refs)==int(row['verseCount'])==f['verseCount'],(k,s)
for r in rules:
 ref,kind,old=r['osisRef'],r['sourceType'],r['sourceSlug']
 assert old not in split(index[ref][kind]);assert ref not in split(entities[kind][old]['verses'])
 if r['targetSlug']:assert r['targetSlug'] in split(index[ref][r['targetType']])
print('rules',len(rules),'tag rows changed',changes,'entities',len(touched))

# All checks passed; install exactly these seven generated files.
for path in ('CSV/Verses.csv','CSV/People.csv','CSV/Places.csv','CSV/WordIndex.csv','json/verses.json','json/people.json','json/places.json'):
 shutil.copyfile(out/path, src/path)
print('Основные таблицы обновлены.')
