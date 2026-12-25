"""Сверка JSON и CSV: по умолчанию публичный экспорт без текста; --private для закрытой рабочей копии."""
import argparse
import csv
import json
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
csv.field_size_limit(sys.maxsize)


def records(table):
    return json.loads((ROOT / "json" / (table + ".json")).read_text(encoding="utf-8"))


def check_tables():
    for table, keys in {
        "books": ["osisName", "bookName", "shortName", "testament", "bookDiv"],
        "chapters": ["osisRef"],
        "verses": ["osisRef", "verseText", "mdText", "richText", "bkiMarkup"],
        "people": ["personLookup", "name", "displayTitle", "gender", "alsoCalled"],
        "places": ["placeLookup", "displayTitle", "kjvName", "featureType", "comment"],
        "peopleGroups": ["groupName"],
        "events": ["title", "eventID"],
        "easton": ["dictLookup", "termLabel", "dictText"],
        "definitions": ["slug", "text"],
    }.items():
        data = records(table)
        assert len({r["id"] for r in data}) == len(data), table
        path = ROOT / "CSV" / (table[0].upper() + table[1:] + ".csv")
        with path.open(encoding="utf-8-sig", newline="") as stream:
            for row, item in zip(csv.DictReader(stream), data, strict=True):
                for key in keys:
                    assert str(item["fields"].get(key, "")) == row[key], (table, item["id"], key)
        print(table, len(data))


def check_verses(db_path):
    verses = records("verses")
    assert len(verses) == 31102
    source = {}
    if db_path:
        db = sqlite3.connect(Path(db_path).resolve().as_uri() + "?mode=ro", uri=True)
        for book, chapter, verse, text in db.execute(
            "select osis,chapter,verse,text from verses join reader_books using(book_number)"
        ):
            source[f"{book}.{chapter}.{verse}"] = text.replace("\u0451", "е").replace("\u0401", "Е")
        assert len(source) == len(verses)
        for r, (osis, name, short) in zip(records("books"), db.execute(
            "select osis,display,short from reader_books order by id"
        ), strict=True):
            f = r["fields"]
            assert (osis, name, short) == (f["osisName"], f["bookName"], f["shortName"])
        db.close()

    links = unplaced = 0
    for r in verses:
        f = r["fields"]
        ref = f["osisRef"]
        if db_path:
            assert f["bkiMarkup"] == source.pop(ref), ref
        assert re.sub(r"<[^>]+>", "", f["bkiMarkup"]) == f["verseText"], ref
        for key in ("mdText", "richText"):
            text = re.sub(r"\[([^\]]+)\]\(/(?:person|place)/[^)]+\)", r"\1", f[key])
            assert text.rstrip("\n").replace("_", "") == f["verseText"], (ref, key)
        links += f["mdText"].count("](/")
        unplaced += len(f.get("unplacedLinks", []))
    assert not source
    print("Ссылки в тексте и отдельно", links, unplaced)

    with (ROOT / "CSV/WordIndex.csv").open(encoding="utf-8-sig", newline="") as stream:
        index = csv.DictReader(stream)
        total = 0
        for i, r in enumerate(verses, 1):
            words = re.findall(r"[А-Яа-я\u0401\u0451́]+(?:-[А-Яа-я\u0401\u0451́]+)*", r["fields"]["verseText"])
            for pos, word in enumerate(words):
                entry = next(index)
                total += 1
                assert (total, i, pos, word) == (
                    int(entry["WordID"]), int(entry["VerseID"]), int(entry["VersePos"]), entry["Word"]
                ), (i, pos, word)
        assert next(index, None) is None
        print("Слов", total)


def check_public():
    """Проверить структуру и полное отсутствие текста в публичном экспорте."""
    verses = records("verses")
    assert len(verses) == 31102
    assert len({r["fields"]["osisRef"] for r in verses}) == 31102
    assert len({r["fields"]["verseID"] for r in verses}) == 31102
    lookup = {name: {r["id"]: r["fields"]["slug"] for r in records(name)}
              for name in ("people", "places")}
    numeric_ids = {
        "PersonID": {int(r["fields"]["personID"]) for r in records("people")},
        "PlaceID": {int(r["fields"]["placeID"]) for r in records("places")},
    }
    text_keys = ("verseText", "richText", "mdText", "bkiMarkup")
    with (ROOT / "CSV/Verses.csv").open(encoding="utf-8-sig", newline="") as stream:
        for i, (row, item) in enumerate(zip(csv.DictReader(stream), verses, strict=True), 1):
            f = item["fields"]
            ref = f["osisRef"]
            assert row["osisRef"] == ref and row["verseID"] == f["verseID"]
            assert all(f.get(k, "") == row[k] == "" for k in text_keys), (ref, "текст в публичном экспорте")
            for kind in ("people", "places"):
                ids = f.get(kind, [])
                slugs = [lookup[kind][id_] for id_ in ids]
                assert slugs == (row[kind].split(",") if row[kind] else []), (ref, kind)
                assert len(ids) == len(set(ids)) == f[kind+"Count"] == int(row[kind+"Count"]), (ref, kind)
    total = 0
    prev_id = 0
    prev_pos = -1
    with (ROOT / "CSV/WordIndex.csv").open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            total += 1
            id_, pos = int(row["VerseID"]), int(row["VersePos"])
            assert 1 <= id_ <= len(verses), id_
            assert not row["Word"] and not row["Punc"], (id_, pos, "текст или пунктуация в публичном индексе")
            assert int(row["WordID"]) == total
            assert ((id_ == prev_id and pos == prev_pos + 1) or
                    (id_ == prev_id + 1 and pos == 0)), (id_, pos)
            ref = verses[id_ - 1]["fields"]["osisRef"]
            assert int(row["VerseNum"]) == int(ref.split(".")[-1]), (ref, id_, pos)
            assert int(row["Chapter"]) == int(ref.split(".")[-2]), (ref, id_, pos)
            for column, valid in numeric_ids.items():
                target = int(row[column])
                assert target == 0 or target in valid, (ref, column, target)
            prev_id, prev_pos = id_, pos
    assert prev_id == 31102 and total == 610947, (prev_id, total)
    print("Публичный экспорт: 31 102 стиха и 610 947 строк индекса; текстовые поля пусты.")


def check_overrides(materialized=False):
    """Проверить редакторский слой на реальных CSV/JSON и обоих направлениях связей."""
    from bki_link_overrides import apply, apply_json, read_rules, split
    def load_csv(name):
        with (ROOT / "CSV" / (name + ".csv")).open(encoding="utf-8-sig", newline="") as stream:
            return list(csv.DictReader(stream))
    rows, people, places = (load_csv(n) for n in ("Verses", "People", "Places"))
    verses_json, people_json, places_json = (records(n) for n in ("verses", "people", "places"))
    rules = read_rules()
    if not materialized:
        apply(rows, people, places, rules)
        apply_json(verses_json, people_json, places_json, rules)
    reverse = {"people": {r["slug"]: r for r in people},
               "places": {r["slug"]: r for r in places}}
    lookup = {name: {r["id"]: r["fields"]["slug"] for r in data}
              for name, data in (("people", people_json), ("places", places_json))}
    vmap = {v["osisRef"]: v for v in rows}
    for r, obj in zip(rows, verses_json, strict=True):
        f = obj["fields"]
        for kind in reverse:
            assert split(r[kind]) == [lookup[kind][id_] for id_ in f.get(kind, [])], (r["osisRef"], kind)
            assert int(r[kind + "Count"]) == f[kind + "Count"] == len(split(r[kind]))
    for rule in rules:
        ref, old_kind, old = (rule[k] for k in ("osisRef", "sourceType", "sourceSlug"))
        dst_kind, dst = rule["targetType"], rule["targetSlug"]
        assert old not in split(vmap[ref][old_kind])
        assert ref not in split(reverse[old_kind][old]["verses"])
        if dst:
            assert dst in split(vmap[ref][dst_kind])
            assert ref in split(reverse[dst_kind][dst]["verses"])
    assert "joshua_1727" in split(vmap["Heb.4.8"]["people"])
    assert "jesus_905" not in split(vmap["Heb.4.8"]["people"])
    assert "joshua_1727" in split(vmap["Acts.7.45"]["people"])
    assert "joseph_1715" in split(vmap["Luke.4.22"]["people"])
    if materialized:
        ref_ids = {row["osisRef"]: i for i, row in enumerate(rows, 1)}
        word_rules = {}
        for rule in rules:
            kind, slug = rule["sourceType"], rule["sourceSlug"]
            column, key = ("PersonID", "personID") if kind == "people" else ("PlaceID", "placeID")
            old = int(reverse[kind][slug][key])
            word_rules.setdefault(ref_ids[rule["osisRef"]], []).append((column, old))
        with (ROOT / "CSV/WordIndex.csv").open(encoding="utf-8-sig", newline="") as stream:
            for word in csv.DictReader(stream):
                for column, old in word_rules.get(int(word["VerseID"]), []):
                    assert int(word[column]) != old, ("устаревшая ссылка в индексе", word["VerseID"], column)
    print("Подтвержденных исправлений ссылок", len(rules))

def check_place_index():
    """Подтвержденные связи с точной проверкой позиции в публичном индексе."""
    from bki_link_overrides import split
    with (ROOT / "CSV/Verses.csv").open(encoding="utf-8-sig", newline="") as stream:
        verses = {r["osisRef"]: r for r in csv.DictReader(stream)}
    with (ROOT / "CSV/Places.csv").open(encoding="utf-8-sig", newline="") as stream:
        places = {r["slug"]: r for r in csv.DictReader(stream)}
    for ref, slug, present in (("1Kgs.7.46", "zarethan_1243", True),
                               ("Isa.60.22", "lord_303", False),
                               ("Isa.60.14", "lord_303", True)):
        assert (slug in split(verses[ref]["places"])) == present
        assert (ref in split(places[slug]["verses"])) == present
    found = False
    with (ROOT / "CSV/WordIndex.csv").open(encoding="utf-8-sig", newline="") as stream:
        for word in csv.DictReader(stream):
            if word["WordID"] == "193891":
                assert (word["VerseID"], word["VersePos"], word["PlaceID"]) == ("8981","12","1243")
                found = True
            if word["VerseID"] == "18844":
                assert word["PlaceID"] != "303"
    assert found
    print("Две дополнительные географические ссылки и позиция слова подтверждены.")


def check_family():
    """Проверить идентификаторы, обратные семейные связи и отсутствие циклов."""
    people = {r["id"]: r["fields"] for r in records("people")}
    by_slug = {v["personLookup"]: k for k, v in people.items()}
    keys = ("father", "mother", "partners", "children", "siblings",
            "halfSiblingsSameMother", "halfSiblingsSameFather")
    with (ROOT / "CSV/People.csv").open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            id_ = by_slug[row["personLookup"]]
            person = people[id_]
            for k in keys:
                links = person.get(k, [])
                assert len(links) == len(set(links)) and id_ not in links
                assert row[k] == ",".join(people[link]["personLookup"] for link in links), (id_, k)
                for link in links:
                    other = people[link]
                    if k in ("father", "mother"):
                        assert id_ in other.get("children", [])
                        assert other["gender"] == ("Мужской" if k == "father" else "Женский")
                    elif k == "children":
                        assert id_ in other.get("father", []) + other.get("mother", [])
                    else:
                        assert id_ in other.get(k, [])
            for k in ("fatherRelationType", "fatherRelationRefs"):
                assert row.get(k, "") == person.get(k, "")
    seen, active = set(), set()
    def visit(id_):
        assert id_ not in active, ("цикл в родословной", id_)
        if id_ in seen:
            return
        active.add(id_)
        for k in ("father", "mother"):
            for other in people[id_].get(k, []):
                visit(other)
        active.remove(id_)
        seen.add(id_)
    for id_ in people:
        visit(id_)
    jesus = people[by_slug["jesus_905"]]
    assert jesus["fatherRelationType"] == "земной отец, не биологический"
    assert not jesus.get("siblings")
    assert set(jesus["halfSiblingsSameMother"]) == {by_slug[s] for s in
        ("james_719", "joses_1721", "jude_1756", "simon_2747")}
    print("Родственные связи:", len(people), "людей; все идентификаторы, обратные связи и отсутствие циклов подтверждены.")


def check_place_types():
    """Проверить полноту классификации и явные неопределенные случаи."""
    places = {r["fields"]["placeLookup"]: r["fields"] for r in records("places")}
    assert len(places) == 1296
    assert all(v.get("featureType") for v in places.values())
    unknown = {k for k, v in places.items() if v["featureType"] == "Не установлен"}
    with (ROOT / "data-quality/places-types-unresolved.csv").open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == len({row["slug"] for row in rows})
    assert {row["slug"] for row in rows} == unknown
    assert all(row["основание"] for row in rows)
    print("Классификация мест:", len(places), "записей;", len(unknown), "явно неопределенных типов.")


def check_place_relationships():
    """Проверить эквивалентность CSV и JSON, обратные географические связи и целостность карты."""
    places = {r["id"]: r["fields"] for r in records("places")}
    by_slug = {v["placeLookup"]: k for k, v in places.items()}
    keys = {"canonicalPlace": "otherNames", "otherNames": "canonicalPlace",
            "partOf": "parts", "parts": "partOf", "near": "nearby", "nearby": "near"}
    with (ROOT / "CSV/Places.csv").open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            id_ = by_slug[row["placeLookup"]]
            place = places[id_]
            for k, rev in keys.items():
                links = place.get(k, [])
                assert len(links) == len(set(links)) and id_ not in links
                assert row[k] == ",".join(places[x]["placeLookup"] for x in links), (id_, k)
                for other in links:
                    assert id_ in places[other].get(rev, []), (id_, k, other)
            if place.get("canonicalPlace"):
                assert len(place["canonicalPlace"]) == 1
            for k in ("canonicalPlaceBasis", "canonicalPlaceRefs"):
                assert row[k] == place.get(k, ""), (id_, k)
    with (ROOT / "data-quality/canonical-place-basis-reviewed.csv").open(encoding="utf-8-sig", newline="") as stream:
        audit = list(csv.DictReader(stream))
    actual = {f["placeLookup"]: f for f in places.values() if f.get("canonicalPlace")}
    assert len(audit) == len(actual) == len({r["slug"] for r in audit})
    valid_refs = {r["fields"]["osisRef"] for r in records("verses")}
    for r in audit:
        place = actual[r["slug"]]
        assert places[place["canonicalPlace"][0]]["placeLookup"] == r["canonicalSlug"]
        assert place["canonicalPlaceBasis"] == r["основание"]
        assert place["canonicalPlaceRefs"] == r["ссылки_OSIS"]
        assert set(r["ссылки_OSIS"].split(",")) <= valid_refs
    print("Канонические связи:", len(actual), "проверены с указанием основания и ссылок.")
    geo = json.loads((ROOT / "geo/bible-places.geojson").read_text(encoding="utf-8"))
    ids = {x["@id"] for x in geo["features"]}
    assert len(ids) == len(geo["features"])
    for f in geo["features"]:
        for rel in f.get("relations", []):
            assert rel["relationTo"] in ids, (f["@id"], rel["relationTo"])
    print("Карта:", len(ids), "отдельных записей; обратные связи и ID проверены.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--public", action="store_true", help="публичный экспорт без текста (по умолчанию)")
    mode.add_argument("--private", action="store_true", help="закрытая рабочая копия с текстом")
    parser.add_argument("--materialized", action="store_true", default=True, help="проверить исправления прямо в основных файлах (режим по умолчанию)")
    parser.add_argument("database", nargs="?", help="необязательная исходная SQLite для закрытой копии")
    args = parser.parse_args()
    if args.public and args.database:
        parser.error("SQLite допустима только для закрытой рабочей копии")
    check_tables()
    if args.private or args.database:
        check_verses(args.database)
    else:
        check_public()
        check_overrides(args.materialized)
        check_place_index()
        from linked_counts import process
        process()
        from check_graph_links import check
        check()
        check_family()
        check_place_types()
        check_place_relationships()
