#!/usr/bin/env python3
"""Сборка описания пакета Theographic по CSV и справочнику полей JSON.

Запуск из корня репозитория: python3 etl/build_datapackage.py
"""
import csv, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs" / "json-fields-documentation.md"
csv.field_size_limit(sys.maxsize)

# Файл, код ресурса, раздел документации, название, описание, первичный ключ.
TABLES = [
    ("Books.csv", "books", "Books", "Книги",
     "66 книг БКИ 2025, их названия и сокращения, коды OSIS, авторы, разделы и статистика.", "osisName"),
    ("Chapters.csv", "chapters", "Chapters", "Главы",
     "1189 глав с указанием книги, авторов, стихов, числа людей и мест.", "osisRef"),
    ("Verses.csv", "verses", "Verses", "Стихи",
     "31 102 стиха БКИ 2025 с разметкой, ссылками на людей, места, группы и события.", "osisRef"),
    ("People.csv", "people", "People", "Люди",
     "3068 записей с именами, родственными связями, датами и местами рождения и смерти, группами и стихами.", "personLookup"),
    ("PeopleGroups.csv", "people-groups", "PeopleGroups", "Группы людей",
     "Колена, народы и другие группы, их участники, события и стихи.", "groupName"),
    ("Places.csv", "places", "Places", "Места",
     "1296 записей о местах с координатами, типами объектов, связями и упоминаниями в стихах.", "placeLookup"),
    ("Events.csv", "events", "Events", "События",
     "501 событие с датами, длительностью, участниками, местами и стихами. Даты Старого Завета и Евангелий следуют хронологии Флойда Нолена Джонса, а даты Деяний — Тодда Этвуда. Годы указаны в астрономической системе ISO 8601 (−4003 соответствует 4004 г. до н. э.).", "eventID"),
    ("Easton.csv", "easton", "Easton", "Библейский словарь Истона",
     "Статьи словаря Истона 1897 года в издании CCEL со ссылками на людей и места.", "dictLookup"),
    ("Definitions.csv", "definitions", "Definitions", "Справочные статьи",
     "4863 черновые статьи о людях, местах и событиях со ссылками на стихи и источники.", "slug"),
]

REPO = "https://github.com/Dmitrij1776/theographic-bible-metadata-RU/blob/master/"

# Поля связей CSV содержат ключи, в JSON обычно используются идентификаторы записей.
KIND = {
    "person": "personLookup", "place": "placeLookup", "verse": "osisRef стиха",
    "chapter": "osisRef главы", "book": "osisName", "group": "groupName",
    "event": "названия событий", "easton": "dictLookup",
}
CSV_LINKS = {
    "Books": {"placeWritten": ("Место написания", "place"),
              "chapters": ("Главы книги", "chapter"),
              "writers": ("Традиционно указываемые авторы", "person")},
    "Chapters": {"book": ("Книга", "book"),
                 "writer": ("Авторы главы", "person"),
                 "verses": ("Стихи главы", "verse")},
    "Verses": {"book": ("Книга", "book"),
               "chapter": ("Глава", "chapter"),
               "people": ("Люди, названные в стихе", "person"),
               "places": ("Упомянутые места", "place"),
               "peopleGroups": ("Упомянутые группы", "group"),
               "event": ("События", "event")},
    "People": {"birthPlace": ("Место рождения", "place"),
               "deathPlace": ("Место смерти", "place"),
               "memberOf": ("Группы, включая колена и семьи", "group"),
               "eastons": ("Статьи словаря Истона", "easton"),
               "verses": ("Упоминания в стихах", "verse"),
               "mother": ("Мать", "person"),
               "father": ("Отец", "person"),
               "partners": ("Супруги или партнеры", "person"),
               "children": ("Дети", "person"),
               "siblings": ("Родные братья и сестры", "person"),
               "halfSiblingsSameMother": ("Единоутробные братья и сестры", "person"),
               "halfSiblingsSameFather": ("Единокровные братья и сестры", "person"),
               "chaptersWritten": ("Авторство глав", "chapter")},
    "PeopleGroups": {"members": ("Члены группы", "person"),
                     "partOf": ("Родительская группа", "group"),
                     "verses": ("Стихи с упоминанием группы", "verse"),
                     "events_dev": ("События с участием группы", "event")},
    "Places": {"canonicalPlace": ("Основная запись для другого названия места", "place"),
               "otherNames": ("Другие названия места", "place"),
               "partOf": ("Территории, включающие данное место", "place"),
               "parts": ("Объекты на данной территории", "place"),
               "near": ("Близлежащие места", "place"),
               "nearby": ("Объекты, ссылающиеся на это место через поле near", "place"),
               "verses": ("Упоминания в стихах", "verse"),
               "eastons": ("Статьи словаря Истона", "easton"),
               "peopleBorn": ("Родились здесь", "person"),
               "peopleDied": ("Умерли здесь", "person"),
               "booksWritten": ("Книги, написанные здесь", "book"),
               "eventsHere": ("События в этом месте", "event")},
    "Events": {"predecessor": ("Предшествующее событие", "event"),
               "partOf": ("Более крупное событие", "event"),
               "verses": ("Стихи с описанием события", "verse"),
               "participants": ("Участники", "person"),
               "locations": ("Места событий", "place"),
               "groups": ("Группы участников", "group")},
    "Easton": {"personLookup": ("Люди, описанные в статье", "person"),
               "placeLookup": ("Места, описанные в статье", "place")},
}
CSV_TEXT = {
    "People": {
        "isProperName": "Значение checked для собственного имени. Для описательного обозначения поле пусто.",
        "ambiguous": "Значение checked, если еще нужно различить одноименных людей.",
        "birthYear": "Предполагаемый год рождения по Джонсу в астрономической нумерации ISO 8601.",
        "deathYear": "Предполагаемый год смерти в той же системе, что и birthYear.",
        "dictText": "Текст соответствующего раздела словаря Истона с разметкой Markdown.",
        "events": "Названия событий через запятую. Названия с запятыми заключены в двойные кавычки.",
        "occupations": "Род занятий. Зарезервировано для дальнейшего заполнения.",
        "eventGroups": "Группы событий. Зарезервировано для дальнейшего заполнения.",
        "Disambiguation (temp)": "Временное уточнение для различения тезок.",
    },
    "Places": {
        "ambiguous": "Значение checked, если еще нужно различить одноименные места.",
        "dictText": "Текст соответствующего раздела словаря Истона с разметкой Markdown.",
    },
    "Easton": {"itemNum": "Номер значения слова в списке. Вне списка используется 0.0."},
    "Verses": {
        "verseNum": "Номер стиха в главе.",
        "verseText": "Текст стиха БКИ 2025 без тегов.",
        "bkiMarkup": "Разметка БКИ 2025 с курсивом и границами абзацев.",
        "unplacedLinks": "Адреса ссылок KJV, для которых в БКИ нет подходящего слова.",
    },
    "Books": {"yearWritten": "Предполагаемый год написания. Заполнен для 21 книги из 66."},
    "Definitions": {
        "slug": "Ключ статьи.", "person": "Ключ человека.", "place": "Ключ места.",
        "event": "Название события.", "text": "Русский текст статьи.", "citations": "Ссылки OSIS на стихи.",
        "status": "Статус исходной статьи.", "confidence": "Оценка уверенности в оригинале.",
        "model": "Модель, создавшая оригинал.", "generatedAt": "Дата создания оригинала.",
        "batchId": "Идентификатор пакета.", "sources": "Источники.", "checkProblems": "Замечания проверки.",
        "reviewNotes": "Примечания редактора.", "reviewedAt": "Дата проверки.",
    },
}
MODIFIED_UTC = "Дата и время изменения по UTC в формате YYYY-MM-DD HH:MM."
MODIFIED_EVENTS = "Центральное время США в формате MM/DD/YYYY h:mmam."


def absolute_links(text):
    """Преобразование относительных ссылок в адреса GitHub."""
    def fix(m):
        target = m.group(2)
        if re.match(r"[a-z]+:", target) or target.startswith("#"):
            return m.group(0)
        path = target[3:] if target.startswith("../") else "docs/" + target
        return f"[{m.group(1)}]({REPO}{path})"
    return re.sub(r"\[([^\]]+)\]\(([^)]+)\)", fix, text)


def example(col):
    for v in col:
        if v:
            first = next(csv.reader([v]))[0]
            return first
    return None

WORDINDEX_FIELDS = {
    "BookID": "Номер книги по порядку, начиная с Генезиса.",
    "Chapter": "Номер главы.", "ParaID": "Номер абзаца исходного указателя.",
    "SentID": "Номер предложения.", "VerseNum": "Номер стиха в главе.",
    "VerseID": "Порядковый номер стиха.", "VersePos": "Позиция в стихе, начиная с нуля.",
    "WordID": "Порядковый номер слова.", "Word": "Слово в БКИ 2025.",
    "Punc": "Пунктуация после слова.", "Italic": "Курсив обозначен числом −1, прямой шрифт нулем.",
    "cParen": "Закрывающая скобка после слова.", "oParen": "Открывающая скобка перед словом.",
    "Syllables": "Число гласных в слове.", "YearNum": "Год в астрономической нумерации ISO 8601.",
    "PersonID": "Идентификатор человека или 0.", "PlaceID": "Идентификатор места или 0.",
    "RunCharLen": "Длина текста от начала стиха до следующего слова с учетом разделителя.",
}


def parse_docs():
    """Сбор типов, статусов и описаний полей по разделам."""
    sections, current = {}, None
    for line in DOCS.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^## (\w+)", line)
        if m:
            current = m.group(1)
            sections.setdefault(current, {})
            continue
        m = re.match(r"^\|\s*`([^`]+)`(?:\s*,\s*`[^`]+`)*\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*(.*)\|\s*$", line)
        if m and current:
            name, typ, status, desc = (s.strip() for s in m.groups())
            sections[current][name] = (typ, status, desc)
    return sections


def infer_type(values):
    vals = [v for v in values if v != ""]
    if not vals:
        return "string"
    if all(re.fullmatch(r"-?\d+", v) for v in vals):
        return "integer"
    if all(re.fullmatch(r"-?\d+(\.\d+)?", v) for v in vals):
        return "number"
    return "string"


def read_csv(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.reader(f))
    return rows[0], rows[1:]


def table_resource(fname, name, section, title, description, pk, docs):
    header, rows = read_csv(ROOT / "CSV" / fname)
    cols = list(zip(*rows)) if rows else [[] for _ in header]
    docfields = docs.get(section, {})
    links, texts = CSV_LINKS.get(section, {}), CSV_TEXT.get(section, {})
    fields = []
    for i, col in enumerate(header):
        f = {"name": col, "type": infer_type(cols[i])}
        typ, status, desc = docfields.get(col, ("", "", ""))
        if col in links:
            meaning, kind = links[col]
            desc = f"{meaning}, через запятую указаны {KIND[kind]}"
            ex = example(cols[i])
            desc += f" (например, `{ex}`)." if ex else "."
            if kind == "event":
                desc += " Названия с запятыми заключены в двойные кавычки."
        elif col in texts:
            desc = texts[col]
        elif col == "modified":
            desc = MODIFIED_EVENTS if section == "Events" else MODIFIED_UTC
        if desc:
            # В CSV кавычки вокруг строк из примеров JSON не нужны.
            desc = re.sub(r'`"([^"`]*)"`', r'`\1`', desc)
            f["description"] = absolute_links(desc)
        if status:
            f["status"] = status
        fields.append(f)
    schema = {"fields": fields}
    if pk and pk in header and len(set(cols[header.index(pk)])) == len(rows):
        schema["primaryKey"] = pk
    return {
        "name": name, "title": title, "description": description,
        "path": f"CSV/{fname}", "format": "csv", "mediatype": "text/csv",
        "encoding": "utf-8-sig", "profile": "tabular-data-resource", "schema": schema,
    }


def main():
    docs = parse_docs()
    resources = [table_resource(*t, docs) for t in TABLES]

    header, rows = read_csv(ROOT / "CSV" / "WordIndex.csv")
    cols = list(zip(*rows))
    resources.append({
        "name": "word-index", "title": "Указатель слов",
        "description": "610 947 слов БКИ 2025 с позициями, пунктуацией, курсивом и ссылками на людей и места.",
        "path": "CSV/WordIndex.csv", "format": "csv", "mediatype": "text/csv",
        "encoding": "utf-8", "profile": "tabular-data-resource",
        "schema": {"fields": [
            dict({"name": c, "type": infer_type(cols[i])},
                 **({"description": WORDINDEX_FIELDS[c]} if c in WORDINDEX_FIELDS else {}))
            for i, c in enumerate(header)]},
    })

    json_names = [(fname[:-4][:1].lower() + fname[:-4][1:], title)
                  for fname, _, _, title, _, _ in TABLES]
    for stem, title in json_names:
        resources.append({
            "name": f"{re.sub(r'(?<!^)(?=[A-Z])', '-', stem).lower()}-json", "title": f"{title} (JSON)",
            "description": f"{title} в виде массива записей Airtable ({{id, createdTime, fields}}). В полях связей хранятся массивы идентификаторов. См. [описание полей JSON]({REPO}docs/json-fields-documentation.md).",
            "path": f"json/{stem}.json", "format": "json", "mediatype": "application/json",
        })

    resources += [
        {"name": "bible-places-geojson", "title": "Библейские места (Linked Places Format)",
         "description": "Коллекция GeoJSON из 1030 мест с названиями, датами, связями и ссылками на Pleiades, Wikidata, OpenBible.info и Digital Manna.",
         "path": "geo/bible-places.geojson", "format": "geojson", "mediatype": "application/geo+json"},
        {"name": "pauls-journeys-geojson", "title": "Миссионерские путешествия Павла",
         "description": "Коллекция GeoJSON с 44 остановками, 67 отрезками пути и ссылками на стихи.",
         "path": "geo/pauls_journeys_all.geojson", "format": "geojson", "mediatype": "application/geo+json"},
    ]

    package = {
        "profile": "data-package",
        "name": "theographic-bible-metadata-ru",
        "title": "Theographic — метаданные Библии на русском языке",
        "description": "Граф знаний по БКИ 2025. Связывает 31 102 стиха с людьми, местами, группами, событиями и словарными статьями.",
        "homepage": "https://github.com/Dmitrij1776/theographic-bible-metadata-RU",
        "keywords": ["Библия", "БКИ 2025", "граф знаний", "библейские имена", "библейская география",
                     "хронология", "географический указатель", "Linked Places Format", "словарь Истона"],
        "licenses": [{"name": "CC-BY-SA-4.0", "path": "https://creativecommons.org/licenses/by-sa/4.0/",
                      "title": "Creative Commons С указанием авторства — С сохранением условий 4.0"}],
        "contributors": [{"title": "Robert Rouse", "role": "author", "email": "robert@viz.bible", "path": "https://viz.bible/"}],
        "sources": [
            {"title": "БКИ 2025 (русский текст), KJV 1769 (исходные связи)"},
            {"title": "Библейский словарь Истона (1897), издание CCEL в формате XML", "path": "https://www.ccel.org/ccel/easton/ebd2.xml"},
            {"title": "STEPBible TIPNR", "path": "https://github.com/STEPBible/STEPBible-Data"},
            {"title": "Геокодирование Библии OpenBible.info", "path": "https://www.openbible.info/geo/"},
            {"title": "Pleiades — справочник исторических мест", "path": "https://pleiades.stoa.org/"},
            {"title": "Флойд Нолен Джонс, «Хронология Старого Завета»", "path": "https://floydnolenjonesministries.com/chronology/"},
        ],
        "resources": resources,
    }
    out = ROOT / "datapackage.json"
    out.write_text(json.dumps(package, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Файл {out} записан. Число ресурсов — {len(resources)}")


if __name__ == "__main__":
    main()
