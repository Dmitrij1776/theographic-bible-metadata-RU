"""Подтвержденные исправления связей БКИ поверх исходных ID Theographic.

Для чтения карточек и списка упоминаний вызывайте apply(rows, people, places).
rows — CSV-строки Verses, people/places — CSV-строки соответствующих таблиц.
Функция изменяет только переданные в память строки; файлы источника не переписывает.
"""
import csv
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RULES = ROOT / "data-quality/bki-link-overrides.csv"

def read_rules():
    with RULES.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))

def split(value):
    return value.split(",") if value else []

def apply(rows, people, places, rules=None):
    """Исправить связанные сущности стиха и обратные списки, сохранив все ID."""
    rules = read_rules() if rules is None else rules
    vmap = {v["osisRef"]: v for v in rows}
    entity = {"people": {r["slug"]: r for r in people},
              "places": {r["slug"]: r for r in places}}
    touched = set()
    for rule in rules:
        ref, old_kind, old = (rule[k] for k in ("osisRef", "sourceType", "sourceSlug"))
        dst_kind, dst = rule["targetType"], rule["targetSlug"]
        verse = vmap[ref]
        assert old in entity[old_kind], rule
        vals = split(verse[old_kind])
        if old in vals:
            vals.remove(old)
        verse[old_kind] = ",".join(vals)
        verse[old_kind + "Count"] = str(len(vals))
        touched.add((old_kind, old))
        if dst:
            assert dst in entity[dst_kind], rule
            vals = split(verse[dst_kind])
            if dst not in vals:
                vals.append(dst)
            verse[dst_kind] = ",".join(vals)
            verse[dst_kind + "Count"] = str(len(vals))
            touched.add((dst_kind, dst))
    # Rebuild only affected reverse lists from the corrected verse links.
    refs = defaultdict(list)
    for verse in rows:
        for kind in entity:
            for slug in split(verse[kind]):
                if (kind, slug) in touched:
                    refs[kind, slug].append(verse["osisRef"])
    for kind, slug in touched:
        row = entity[kind][slug]
        row["verses"] = ",".join(refs[kind, slug])
        row["verseCount"] = str(len(refs[kind, slug]))
    return len(rules)

def apply_json(verses, people, places, rules=None):
    """Те же подтвержденные исправления в JSON-формате с Airtable ID."""
    rules = read_rules() if rules is None else rules
    vmap = {v["fields"]["osisRef"]: v["fields"] for v in verses}
    lookup = {name: {r["fields"]["slug"]: r["id"] for r in data}
              for name, data in (("people", people), ("places", places))}
    for rule in rules:
        ref, kind, src = (rule[k] for k in ("osisRef", "sourceType", "sourceSlug"))
        dst_kind, dst = rule["targetType"], rule["targetSlug"]
        f = vmap[ref]
        old_id = lookup[kind][src]
        vals = [id_ for id_ in f.get(kind, []) if id_ != old_id]
        if vals:
            f[kind] = vals
        else:
            f.pop(kind, None)
        f[kind+"Count"] = len(vals)
        if dst:
            new_id = lookup[dst_kind][dst]
            vals = list(f.get(dst_kind, []))
            if new_id not in vals:
                vals.append(new_id)
            f[dst_kind] = vals
            f[dst_kind+"Count"] = len(vals)
    return len(rules)
