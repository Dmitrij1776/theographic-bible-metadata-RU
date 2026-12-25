"""Материализация двух проверенных географических ссылок; без текста БКИ."""
import csv, json, shutil, tempfile
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
def read(n):
    with (ROOT / f'CSV/{n}.csv').open(encoding='utf-8-sig', newline='') as f:
        r = csv.DictReader(f)
        return r.fieldnames, list(r)
def split(s): return s.split(',') if s else []
def main():
    vc, verses = read('Verses')
    pc, places = read('Places')
    vj = json.loads((ROOT/'json/verses.json').read_text())
    pj = json.loads((ROOT/'json/places.json').read_text())
    vr = {r['osisRef']:r for r in verses}
    vjr = {r['fields']['osisRef']:r for r in vj}
    pr = {r['slug']:r for r in places}
    pjr = {r['fields']['slug']:r for r in pj}
    pairs = [('1Kgs.7.46','zarethan_1243',True),('Isa.60.22','lord_303',False)]
    for ref,slug,add in pairs:
        r, f = vr[ref],vjr[ref]['fields']
        slugs = split(r['places'])
        pid = pjr[slug]['id']
        ids = f.get('places',[])
        assert (slug in slugs)==(pid in ids)
        if add and slug not in slugs: slugs.append(slug); ids.append(pid)
        if not add and slug in slugs: slugs.remove(slug); ids.remove(pid)
        r['places']=','.join(slugs); r['placesCount']=str(len(slugs))
        if ids:f['places']=ids
        else:f.pop('places',None)
        f['placesCount']=len(ids)
        refs = [v['osisRef'] for v in verses if slug in split(v['places'])]
        p = pr[slug]; p['verses']=','.join(refs); p['verseCount']=str(len(refs))
        pf = pjr[slug]['fields']; pf['verses']=[vjr[k]['id'] for k in refs];pf['verseCount']=len(refs)
    # WordIndex uses the zero-based Russian word position, not the English token.
    # In 1Kgs.7.46 the final token at position 12 (WordID 193891) is the
    # inflected place name Цартаном; the original place ID is 0.
    seq = {v['osisRef']:str(i) for i,v in enumerate(verses,1)}
    assert seq['1Kgs.7.46']=='8981' and seq['Isa.60.22']=='18844'
    assert pr['zarethan_1243']['placeID']=='1243' and pr['lord_303']['placeID']=='303'
    with tempfile.TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        with (ROOT/'CSV/WordIndex.csv').open(encoding='utf-8-sig',newline='') as f,(tmp/'WordIndex.csv').open('w',encoding='utf-8-sig',newline='') as g:
            reader=csv.DictReader(f); writer=csv.DictWriter(g,reader.fieldnames,quoting=csv.QUOTE_ALL,lineterminator='\n'); writer.writeheader()
            seen=0
            for r in reader:
                assert not r['Word'] and not r['Punc']
                if r['VerseID']=='8981' and r['VersePos']=='12':
                    assert r['WordID']=='193891' and r['PlaceID'] in ('0','1243')
                    r['PlaceID']='1243';seen+=1
                if r['VerseID']=='18844' and r['PlaceID']=='303':r['PlaceID']='0'
                writer.writerow(r)
            assert seen==1
        for n,cols,rows in [('Verses',vc,verses),('Places',pc,places)]:
            with (tmp/f'{n}.csv').open('w',encoding='utf-8-sig',newline='') as f:
                w=csv.DictWriter(f,cols,lineterminator='\n');w.writeheader();w.writerows(rows)
        for n,data,indent in [('verses',vj,4),('places',pj,2)]:
            (tmp/f'{n}.json').write_text(json.dumps(data,ensure_ascii=False,indent=indent)+'\n')
        for ref,slug,add in pairs:
            assert (slug in split(vr[ref]['places']))==add
            assert (ref in split(pr[slug]['verses']))==add
        for r in verses:
            assert all(not r[k] for k in ('verseText','richText','mdText','bkiMarkup'))
        for n,p in [('Verses.csv','CSV'),('Places.csv','CSV'),('WordIndex.csv','CSV'),('verses.json','json'),('places.json','json')]:
            shutil.copyfile(tmp/n,ROOT/p/n)
    print('Две географические ссылки проверены и применены.')
if __name__=='__main__':main()
