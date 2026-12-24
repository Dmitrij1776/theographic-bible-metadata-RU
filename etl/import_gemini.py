#!/usr/bin/env python3
"""Проверка двух XLSX с переводом. По умолчанию ничего не изменяет.
Исходные XLSX обязательны; подлинность оригинала сверяется по постоянному ID.
--stage создает отдельный каталог файлов только после успешной проверки.
"""
import argparse
import collections
import csv
import json
import re
import sys
from pathlib import Path

import openpyxl

csv.field_size_limit(sys.maxsize)
KINDS = {
    "easton": ("dictText", "termID", 6519, "Easton.csv"),
    "definitions": ("text", "slug", 4863, "Definitions.csv"),
}
LINK = re.compile(r"\]\(([^)]+)\)")
CYRILLIC = re.compile(r"[А-Яа-яЁё]")
YO = re.compile(r"[Ёё]")
HEADERS = {
    "easton": ("Пакет","ID записи","termID","Заголовок EN","Заголовок RU",
               "Связанные имена и места БКИ","Английский оригинал","Текущий русский текст",
               "Статус вычитки","Исправленный русский текст","Примечание редактора"),
    "definitions": ("Пакет","ID записи","slug","Связанная карточка БКИ","Ссылки OSIS",
                    "Источники","Английский оригинал","Текущий русский текст",
                    "Статус вычитки","Исправленный русский текст","Примечание редактора"),
}


def text(value):
    return "" if value is None else str(value)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def load_workbook(path, kind):
    """Формулы не вычисляются и не принимаются как данные."""
    w = openpyxl.load_workbook(path, read_only=True, data_only=False)
    try:
        if len(w.worksheets) != 1:
            raise ValueError(f"{path.name}: ожидался один лист")
        rows = w.active.iter_rows()
        actual = tuple(text(c.value) for c in next(rows))
        if actual[:11] != HEADERS[kind] or any(actual[11:]):
            raise ValueError(f"{path.name}: изменены заголовки колонок")
        result = {}
        for no, row in enumerate(rows, 2):
            vals = [c.value for c in row]
            if not any(v is not None and v != "" for v in vals):
                continue
            if any(c.data_type == "f" for c in row):
                raise ValueError(f"{path.name}, строка {no}: формула внутри данных")
            if any(text(v) for v in vals[11:]):
                raise ValueError(f"{path.name}, строка {no}: неожиданные колонки")
            vals = vals[:11] + [None] * max(0, 11 - len(vals))
            if vals[9] is not None and not isinstance(vals[9], str):
                raise ValueError(f"{path.name}, строка {no}: J должен содержать текст")
            vals = tuple(map(text, vals))
            sid = vals[1]
            if not sid or sid in result:
                raise ValueError(f"{path.name}, строка {no}: пустой или повторный ID {sid}")
            result[sid] = vals
        return result
    finally:
        w.close()


def source_equal(cell, original):
    # 24 исходные строки со знаком формулы были экранированы техническим апострофом.
    return cell == original or (original.startswith(("=", "'=")) and cell == "'" + original)


def validate(kind, reference, returned, origin, current):
    body, key, expected, _ = KINDS[kind]
    issues, warnings, translations = [], [], {}
    def issue(sid, code, detail=""):
        issues.append({"id": sid, "code": code, "detail": detail})
    def warn(sid, code, detail=""):
        warnings.append({"id": sid, "code": code, "detail": detail})
    if len(reference) != expected or len(origin) != expected or len(current) != expected:
        issue("", "count_mismatch", f"reference={len(reference)}, source={len(origin)}, current={len(current)}, expected={expected}")
    for label, other in (("source", origin), ("current", current), ("returned", returned)):
        for sid in sorted(reference.keys() - other.keys()):
            issue(sid, "missing_id", label)
        for sid in sorted(other.keys() - reference.keys()):
            issue(sid, "unexpected_id", label)
    for sid, row in reference.items():
        if sid not in origin or sid not in current or sid not in returned:
            continue
        source, live = origin[sid], current[sid]
        if row[2] != text(source.get(key)) or row[2] != text(live.get(key)):
            issue(sid, "stable_key_changed")
        en = text(source.get(body))
        if not source_equal(row[6], en):
            issue(sid, "original_changed")
        if not source_equal(row[7], text(live.get(body))):
            issue(sid, "draft_changed_since_export")
        new = returned[sid]
        changed = [chr(65+i) for i in range(9) if new[i] != row[i]]
        if changed:
            issue(sid, "immutable_columns_changed", ",".join(changed))
        translation, note = new[9], new[10]
        if note.strip():
            warn(sid, "editorial_note", note[:500])
        if not en.strip():
            if translation.strip():
                issue(sid, "invented_empty_source")
            else:
                translations[sid] = ""
            continue
        if not translation.strip():
            issue(sid, "missing_translation")
            continue
        if collections.Counter(LINK.findall(en)) != collections.Counter(LINK.findall(translation)):
            issue(sid, "markdown_targets_changed")
        if len(en) >= 100 and not 0.35 <= len(translation)/len(en) <= 3.5:
            warn(sid, "length_outlier", f"{len(en)} → {len(translation)}")
        if not CYRILLIC.search(translation) and CYRILLIC.search(row[7]):
            warn(sid, "no_russian_text")
        if YO.search(translation):
            warn(sid, "yo_requires_name_check")
        translations[sid] = translation
    return translations, issues, warnings


def load_index(path):
    data = read_json(path)
    index = {x["id"]: x["fields"] for x in data}
    if len(index) != len(data):
        raise ValueError(f"{path}: повторный ID")
    return data, index


def plain_md(value):
    return re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", value)


def normalized_english(value):
    return re.sub(r"[^a-z0-9]", "", value.lower())


def write_csv(path, cols, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=cols)
        writer.writeheader()
        writer.writerows(rows)


def csv_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        return reader.fieldnames, list(reader)


def stage(root, upstream, directory, translations):
    """Сохраняет только проверенный новый набор, не пишет в рабочую ветку."""
    directory.mkdir(parents=True, exist_ok=False)
    new_easton = translations["easton"]
    original_easton = load_index(upstream/"easton.json")[1]
    result = {"legacy_dictionaryText_preserved": []}
    for kind, (body, key, expected, csvname) in KINDS.items():
        data, _ = load_index(root/"json"/(kind+".json"))
        cols, rows = csv_rows(root/"CSV"/csvname)
        if len(rows) != len(data):
            raise ValueError(f"{kind}: несовпадение количества CSV и JSON")
        for r, entry in zip(rows, data, strict=True):
            f = entry["fields"]
            # CSV без Airtable ID, поэтому дополнительно проверяем порядок и старый текст.
            if r[key] != text(f.get(key)) or r[body] != text(f.get(body)):
                raise ValueError(f"{kind}: несовпадение CSV и JSON: {entry['id']}")
            if kind == "easton" and r["dictLookup"] != text(f.get("dictLookup")):
                raise ValueError(f"{kind}: изменен dictLookup: {entry['id']}")
            value = translations[kind][entry["id"]]
            r[body] = value
            if value or body in f:
                f[body] = value
        write_json(directory/"json"/(kind+".json"), data)
        write_csv(directory/"CSV"/csvname, cols, rows)
    # Связанные dictText — подтвержденные точные копии Easton.
    for table in ("people","places"):
        data, _ = load_index(root/"json"/(table+".json"))
        originals = load_index(upstream/(table+".json"))[1]
        csvname = table.capitalize()+".csv"
        cols, rows = csv_rows(root/"CSV"/csvname)
        for r, entry in zip(rows, data, strict=True):
            f = entry["fields"]; sid = entry["id"]
            if r["slug"] != f["slug"]:
                raise ValueError(f"{table}: несовпадение slug {sid}")
            linked = f.get("eastons", [])
            if linked:
                if len(linked) != 1 or len(f.get("dictText", [])) != 1 or r["dictText"] != f["dictText"][0]:
                    raise ValueError(f"{table}: неожиданные словарные связи {sid}")
                translation = new_easton[linked[0]]
                f["dictText"] = [translation]
                r["dictText"] = translation
            # dictionaryText может быть независимой редакцией/выдержкой; переносим
            # только при подтвержденном совпадении английских текстов.
            if f.get("dictionaryText"):
                orig = originals.get(sid, {}).get("dictionaryText", "")
                if linked and orig and normalized_english(orig) == normalized_english(
                        plain_md(text(original_easton[linked[0]].get("dictText")))):
                    f["dictionaryText"] = plain_md(new_easton[linked[0]])
                else:
                    result["legacy_dictionaryText_preserved"].append({"table":table,"id":sid,"slug":f["slug"],"eastons":linked})
        write_json(directory/"json"/(table+".json"),data)
        write_csv(directory/"CSV"/csvname,cols,rows)
    write_json(directory/"import-report.json",result)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--upstream-json", type=Path, required=True, help="Закрепленные английские JSON исходного проекта.")
    for kind in KINDS:
        parser.add_argument(f"--{kind}-reference", type=Path, required=True)
        parser.add_argument(f"--{kind}-returned", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--approved-review", type=Path, help="JSON список ID, проверенных редактором по предупреждениям.")
    parser.add_argument("--stage", type=Path, help="Отдельный новый каталог для готового импорта; без него только проверка.")
    args = parser.parse_args()
    approved = set(read_json(args.approved_review)) if args.approved_review else set()
    all_translations, report, blocking = {}, {}, False
    for kind in KINDS:
        ref = load_workbook(getattr(args, kind+"_reference"), kind)
        returned = load_workbook(getattr(args, kind+"_returned"), kind)
        origin = load_index(args.upstream_json/(kind+".json"))[1]
        current = load_index(args.root/"json"/(kind+".json"))[1]
        trans, errors, warnings = validate(kind, ref, returned, origin, current)
        pending = [w for w in warnings if w["id"] not in approved]
        report[kind] = {"expected": len(ref), "validated_rows":len(trans), "errors":errors,"warnings":warnings,"pending_review":len(pending)}
        all_translations[kind] = trans
        blocking |= bool(errors or pending)
    report["ready_to_stage"] = not blocking
    write_json(args.report,report)
    for kind in KINDS:
        r=report[kind]; print(kind, "проверено",r["validated_rows"],"/",r["expected"],"ошибок",len(r["errors"]),"требует вычитки",r["pending_review"])
    if blocking:
        print("Импорт заблокирован: проверьте отчет.")
        return 2
    if args.stage:
        stage(args.root,args.upstream_json,args.stage,all_translations)
    return 0


if __name__ == "__main__":
    sys.exit(main())
