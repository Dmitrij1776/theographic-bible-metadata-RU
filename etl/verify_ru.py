"""Сверка JSON и CSV. Необязательный аргумент — путь к исходной базе БКИ 2025."""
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


if __name__ == "__main__":
    check_tables()
    check_verses(sys.argv[1] if len(sys.argv) > 1 else None)
