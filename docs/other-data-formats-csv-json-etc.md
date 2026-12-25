<a id="data-formats-and-downloads"></a>
# Форматы данных и скачивание

Данные Theographic можно бесплатно скачать из этого репозитория GitHub по лицензии [CC BY-SA 4.0](../LICENSE). Данные исходного проекта редактируются в Airtable. Файлы JSON и CSV формируются из них скриптом [`etl/export_airtable.py`](../etl/export_airtable.py), а остальные форматы на этой странице создаются из этих файлов.

| Формат | Где находится | Для чего подходит |
|---|---|---|
| **JSON** | [`json/`](../json) | Предпочтительный источник. Каждый файл содержит массив записей `{id, createdTime, fields}`, а поля связей — массивы идентификаторов записей. См. [описание полей JSON](json-fields-documentation.md). |
| **CSV** | [`CSV/`](../CSV) | Электронные таблицы и базы данных SQL. Таблицы и названия полей совпадают с JSON, но поля связей содержат ключи через запятую (например, `god_1324,jesus_905`, `Gen.1.1,Gen.1.2`) вместо идентификаторов записей. |
| **Указатель слов** | [`CSV/WordIndex.csv`](../CSV/WordIndex.csv) | 610 947 позиций слов БКИ 2025: книга, глава, стих, позиция, курсив, расчет числа слогов, идентификаторы связанных людей и мест и год (ISO 8601). Поля `Word` и `Punc` оставлены пустыми. Файл не создается из Airtable. |
| **GeoJSON** | [`geo/`](../geo) | Построение карт. См. [геопространственные данные](geospatial-data.md). |
| **Neo4j** | [`neo4j/import/`](../neo4j/import) | Графовые запросы. Скрипты Cypher строят граф Neo4j непосредственно из JSON на GitHub. См. [документацию графа Neo4j](neo4j-graph-documentation.md). |
| **GraphQL API** | `https://theographic-api.netlify.app/api/graphql` | Адрес исходного англоязычного API; для локализованных данных запускайте API этого форка. См. [документацию API](api-documentation.md). |
| **Airtable** | [Theographic Bible Data (только чтение)](https://airtable.com/shrlkhIzIUzmx9whR) | Просмотр, фильтрация и разовый экспорт CSV без программирования. См. [просмотр и экспорт данных в Airtable](view-and-export-data-with-airtable.md). |

<a id="tables"></a>
## Таблицы

| Таблица | JSON | CSV | Записей |
|---|---|---|---|
| Книги | `books.json` | `Books.csv` | 66 |
| Главы | `chapters.json` | `Chapters.csv` | 1 189 |
| Стихи | `verses.json` | `Verses.csv` | 31 102 |
| Люди | `people.json` | `People.csv` | 3 068 |
| Группы людей | `peopleGroups.json` | `PeopleGroups.csv` | 23 |
| Места | `places.json` | `Places.csv` | 1 296 |
| События | `events.json` | `Events.csv` | 501 |
| Библейский словарь Истона | `easton.json` | `Easton.csv` | 6 519 |
| Справочные описания | `definitions.json` | `Definitions.csv` | 4 863 |

<a id="using-the-csv-files-in-a-sql-database"></a>
## Использование CSV в базе данных SQL

Файлы CSV не соответствуют нормализованной модели базы данных: связи «многие ко многим» хранятся в одном столбце в виде списков, разделенных запятыми. Для работы в реляционной базе разделите эти столбцы на таблицы связей (например, `verse_people(osisRef, personLookup)`). Соединяйте их по понятным человеку ключам: `osisName` для книг, `osisRef` для глав и стихов; `personLookup`, `placeLookup` и `eventID` для остальных таблиц.

<a id="freshness"></a>
## Актуальность данных

Файлы исходного проекта обновляются из Airtable **ежемесячно** с помощью [процесса экспорта Airtable](https://github.com/robertrouse/theographic-bible-metadata/actions/workflows/airtable-export.yml). В русском форке унаследованный механизм экспорта заменен ручной проверкой во временном каталоге: он не выполняет запись в репозиторий и не создает запрос на слияние. Обновления необходимо сравнивать и локализовать отдельно.

Экспорт берет англоязычные данные из исходной базы. **Не заменяйте ими русские файлы без повторной локализации.** При локальном запуске `python3 etl/export_airtable.py --out /tmp/export` записывает выгрузку в отдельный каталог; скрипт требует `--out` и запрещает выгрузку внутрь рабочего дерева. История изменений [`json/`](https://github.com/robertrouse/theographic-bible-metadata/commits/master/json) показывает время последнего обновления исходных данных. Если нужны данные новее последней выгрузки, [откройте обращение](https://github.com/robertrouse/theographic-bible-metadata/issues) или напишите на [robert@viz.bible](mailto:robert@viz.bible).
