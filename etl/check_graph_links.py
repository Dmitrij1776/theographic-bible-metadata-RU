"""Validate reciprocal record links and event rollups without modifying texts."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABLES = ('people', 'places', 'events', 'peopleGroups', 'verses', 'definitions', 'easton', 'books', 'chapters')
RECIPROCAL = (
    ('verses','people','people','verses'),
    ('verses','places','places','verses'),
    ('verses','event','events','verses'),
    ('verses','peopleGroups','peopleGroups','verses'),
    ('people','birthPlace','places','peopleBorn'),
    ('people','deathPlace','places','peopleDied'),
    ('events','participants','people','timeline'),
    ('events','locations','places','eventsHere'),
    ('events','groups','peopleGroups','events_dev'),
    ('people','memberOf','peopleGroups','members'),
    ('definitions','person','people','definitions'),
    ('definitions','place','places','definitions'),
    ('definitions','event','events','definitions'),
    ('definitions','citations','verses','definitions'),
    ('books','placeWritten','places','booksWritten'),
    ('chapters','writer','people','chaptersWritten'),
    ('easton','personLookup','people','eastons'),
    ('easton','placeLookup','places','eastons'),
    ('verses','book','books','verses'),
    ('verses','chapter','chapters','verses'),
    ('chapters','book','books','chapters'),
)

def check(root=ROOT, repair_rollups=False):
    rows = {name: json.loads((root / 'json' / (name + '.json')).read_text(encoding='utf-8')) for name in TABLES}
    data = {n: {r['id']: r['fields'] for r in rs} for n,rs in rows.items()}
    for n,rs in rows.items():
        assert len(data[n]) == len(rs), (n,'duplicate record ID')
    def pairs(a,k,b):
        result=set()
        for aid,f in data[a].items():
            links=f.get(k,[])
            assert isinstance(links,list) and len(links)==len(set(links)),(a,k,aid,'duplicate or malformed links')
            for bid in links:
                assert bid in data[b],(a,k,aid,bid,'unknown ID')
                result.add((aid,bid))
        return result
    total=0
    for a,k,b,rev in RECIPROCAL:
        forward = pairs(a,k,b)
        backward = {(aid,bid) for bid,aid in pairs(b,rev,a)}
        assert forward == backward,(a,k,b,rev,len(forward-backward),len(backward-forward))
        total += len(forward)
    # A relationship need not be reciprocal if the source models only one direction.
    for a,k,b in [('events','predecessor','events'),('events','partOf','events'),('peopleGroups','partOf','peopleGroups')]:
        pairs(a,k,b)
    changes=[]
    for eid,f in data['events'].items():
        for field,source in [('people (from verses)','people'),('places (from verses)','places')]:
            expected=[x for vid in f.get('verses',[]) for x in data['verses'][vid].get(source,[])]
            actual=f.get(field,[])
            if actual==expected:continue
            if not repair_rollups:raise AssertionError((eid,f.get('eventID'),field,len(actual),len(expected)))
            changes.append((f['eventID'],field,len(actual),len(expected)))
            if expected:f[field]=expected
            else:f.pop(field,None)
    if repair_rollups and changes:
        path=root/'json/events.json'
        path.write_text(json.dumps(rows['events'],ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Проверено {len(RECIPROCAL)} пар полей, {total} взаимных связей; вычисляемые списки событий согласованы.')
    return changes

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repair-rollups',action='store_true',help='rebuild only the two derived event lists from verse relations')
    args=parser.parse_args()
    for change in check(repair_rollups=args.repair_rollups):print(*change,sep='\t')
