"""Экспорт базы Theographic из Airtable в json/ и CSV/.

Использование (из корня репозитория):
    AIRTABLE_TOKEN=pat... python3 etl/export_airtable.py --out /tmp/export

Исходная английская выгрузка должна оставаться вне рабочего дерева русского форка.

Токену нужны права data.records:read и schema.bases:read для базы.

Формат вывода
- json/<table>.json: список записей {id, createdTime, fields}; поля следуют порядку схемы Airtable, отступ — 4.
- CSV/<Table>.csv: UTF-8 с BOM и окончаниями строк LF. Ячейки форматируются как при скачивании
  CSV из Airtable. Основные поля связанных записей соединяются через "," (значения с запятыми
  или кавычками заключаются в кавычки), списки lookup и rollup — через ", ". Столбцы сохраняют
  порядок существующего CSV. Удаленные из Airtable поля исключаются, а новые перечисляются,
  но не добавляются: для экспорта добавьте их в заголовок CSV вручную.
- В обоих форматах записи следуют порядку представления "Grid view", чтобы уменьшить различия выгрузок.

Авторы книг
- `books.writers` — поле rollup для `chapters.writerLookup`, которое получает список ключей
  `personLookup` по связям `writer` глав с помощью ARRAYUNIQUE(ARRAYCOMPACT(ARRAYFLATTEN(values))).
  Каждый автор указан один раз; скрипт экспортирует список в JSON (в CSV значения соединены
  через ", "). Элементы, содержащие ", ", разделяются и очищаются от повторов. Прямой rollup
  связей `writer` объединяет нескольких авторов главы в одну строку (DQ-0012, исправлено в
  ноябре 2026 года), поэтому rollup должен указывать на поле lookup.
- Поля с `(delete)` в названии не включаются в JSON. Устаревшие поля, например `writersOld (delete)`,
  остаются в CSV только при наличии в его заголовке.
- `chapters.writerLookup` служит только для rollup. Оно есть в json/chapters.json, но отсутствует
  в заголовке CSV и потому не экспортируется в CSV/Chapters.csv.

Определения
- Таблица `definitions` содержит созданные определения со ссылками на стихи (theographic-web CP-08)
  и является источником их текста и статуса проверки. Она экспортируется в json/definitions.json
  и CSV/Definitions.csv. theographic-web читает JSON, не публикует строки со статусом `rejected`
  и разрешает ссылки на людей, места, события и стихи через выгрузки того же запуска, поэтому
  экспортируйте все таблицы вместе.
"""
import csv
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE_ID = 'app5UK4s70d5PwupX'
VIEW = 'Grid view'
CSV_NAMES = {
    'books': 'Books', 'chapters': 'Chapters', 'verses': 'Verses', 'places': 'Places',
    'people': 'People', 'peopleGroups': 'PeopleGroups', 'events': 'Events', 'easton': 'Easton',
    'definitions': 'Definitions',
}
LINK_TYPES = {'multipleRecordLinks'}
LIST_TYPES = {'multipleLookupValues', 'rollup'}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if len(sys.argv) != 3 or sys.argv[1] != '--out':
    sys.exit('Укажите --out и отдельный каталог вне репозитория.')
OUT = os.path.realpath(sys.argv[2])
if os.path.commonpath([os.path.realpath(ROOT), OUT]) == os.path.realpath(ROOT):
    sys.exit('Запись исходной базы в рабочее дерево русского форка запрещена.')
# Reject nested symlinks to prevent an explicit outside path from writing into the checkout.
for directory in ('CSV', 'json'):
    target = os.path.join(OUT, directory)
    if os.path.islink(target) or os.path.commonpath([os.path.realpath(ROOT), os.path.realpath(target)]) == os.path.realpath(ROOT):
        sys.exit('Каталог выгрузки не должен ссылаться на рабочее дерево русского форка.')
if os.path.exists(OUT) and (not os.path.isdir(OUT) or os.listdir(OUT)):
    sys.exit('Каталог выгрузки должен быть новым или пустым.')
TOKEN = os.environ.get('AIRTABLE_TOKEN') or sys.exit('Укажите AIRTABLE_TOKEN.')


def get(path, params=None):
    url = 'https://api.airtable.com/v0/' + path
    if params:
        url += '?' + urllib.parse.urlencode(params, doseq=True)
    request = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + TOKEN})
    for attempt in range(6):
        try:
            return json.loads(urllib.request.urlopen(request, timeout=120).read())
        except urllib.error.HTTPError as e:
            if e.code == 429:  # ограничение частоты: Airtable требует паузу в 30 секунд
                time.sleep(30)
                continue
            if e.code >= 500:
                time.sleep(5 * (attempt + 1))
                continue
            raise
        except (TimeoutError, urllib.error.URLError, ConnectionError) as e:
            # При обрыве или зависании соединения повторяем запрос страницы после паузы.
            print(f'  повтор после {type(e).__name__}', flush=True)
            time.sleep(5 * (attempt + 1))
    raise RuntimeError('Не удалось экспортировать данные Airtable (ограничение частоты или сеть)')


def quote(value):
    """Заключить название связанной записи в кавычки по правилам CSV Airtable."""
    if ',' in value or '"' in value:
        return '"' + value.replace('"', '""') + '"'
    return value


def fetch(table_id, **params):
    records, offset = [], None
    while True:
        page = {'pageSize': 100, 'view': VIEW, **params}
        if offset:
            page['offset'] = offset
        data = get(f'{BASE_ID}/{table_id}', page)
        records += data['records']
        offset = data.get('offset')
        time.sleep(0.21)  # не более 5 запросов в секунду
        if not offset:
            return records



def split_joined_list(value):
    """Разделить элементы, соединенные через ', ', сохранив порядок и удалив повторы."""
    if not isinstance(value, list):
        return value
    out, seen = [], set()
    for item in value:
        parts = item.split(', ') if isinstance(item, str) and ', ' in item else [item]
        for part in parts:
            if part in seen or part == '':
                continue
            seen.add(part)
            out.append(part)
    return out


def main():
    tables = get(f'meta/bases/{BASE_ID}/tables')['tables']
    raw, text = {}, {}
    for t in tables:
        raw[t['id']] = fetch(t['id'])
        text[t['id']] = {r['id']: r['fields'] for r in fetch(
            t['id'], cellFormat='string', timeZone='America/Chicago', userLocale='en-us')}
        print(f"получено {t['name']}: {len(raw[t['id']])}", flush=True)

    # Значение основного поля каждой записи для вывода связей в CSV.
    primary = {}
    for t in tables:
        name = next(f['name'] for f in t['fields'] if f['id'] == t['primaryFieldId'])
        for r in raw[t['id']]:
            primary[r['id']] = text[t['id']][r['id']].get(name, '')

    os.makedirs(os.path.join(OUT, 'json'), exist_ok=True)
    os.makedirs(os.path.join(OUT, 'CSV'), exist_ok=True)
    for t in tables:
        fields = {f['name']: f for f in t['fields']}
        order = list(fields)
        records = raw[t['id']]

        json_order = [k for k in order if '(delete)' not in k]
        for r in records:
            fields_out = {k: r['fields'][k] for k in json_order if k in r['fields']}
            if t['name'] == 'books' and 'writers' in fields_out:
                fields_out['writers'] = split_joined_list(fields_out['writers'])
            r['fields'] = fields_out
        with open(os.path.join(OUT, 'json', t['name'] + '.json'), 'w', encoding='utf-8') as f:
            json.dump(records, f, indent=4)

        csv_name = CSV_NAMES.get(t['name'], t['name'][:1].upper() + t['name'][1:])
        csv_path = os.path.join(OUT, 'CSV', csv_name + '.csv')
        existing = os.path.join(ROOT, 'CSV', csv_name + '.csv')
        if os.path.exists(existing):
            with open(existing, encoding='utf-8-sig', newline='') as f:
                header = [h.lstrip('\ufeff') for h in next(csv.reader(f))]
            dropped = [h for h in header if h not in fields]
            header = [h for h in header if h in fields]
            unexported = [k for k in order if k not in header]
            if dropped:
                print(f'  {csv_name}.csv: удалены столбцы, отсутствующие в Airtable: {dropped}')
            if unexported:
                print(f'  {csv_name}.csv: поля Airtable, отсутствующие в CSV (не экспортированы): {unexported}')
        else:
            header = order

        with open(csv_path, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f, lineterminator='\n')
            w.writerow(header)
            for r in records:
                cells = text[t['id']][r['id']]
                row = []
                for h in header:
                    value = r['fields'].get(h)
                    if fields[h]['type'] in LINK_TYPES:
                        row.append(','.join(quote(primary.get(i, '')) for i in value or []))
                    elif (fields[h]['type'] in LIST_TYPES and isinstance(value, list)
                          and all(isinstance(v, str) for v in value)):
                        row.append(', '.join(value))
                    else:
                        row.append(cells.get(h, ''))
                w.writerow(row)
        print(f"записано {t['name']}: json + {csv_name}.csv (записей: {len(records)})")


if __name__ == '__main__':
    main()
