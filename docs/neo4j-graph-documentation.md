<a id="theographic-bible-metadata---neo4j-graph-documentation"></a>
# Theographic Библейские метаданные — Neo4j Документация по графам

В этой документации представлены ссылки на структуру, узлы и связи реализации Theographic графовой базы данных Neo4j.

[Neo4j](https://neo4j.com/) — это графовая база данных, созданная для отслеживания связей через данные, такие как происхождение, социальные сети и влияние. Запросы написаны в [Cypher](https://neo4j.com/docs/cypher-manual/current/), который описывает шаблон узлов и связей, которым необходимо сопоставить. В Theographic одним запросом можно найти все, что связано с отрывком (людей, мест, событий) или проследить полную родословную человека.

<a id="table-of-contents"></a>
## Оглавление
- [Среда и настройка](#environment--setup)
- [Инструкции по импорту](#import-instructions)
- [Модель данных графа](#graph-data-model)
- [Примеры запросов](#example-queries)
- [Полезные ресурсы](#helpful-resources)

<a id="environment--setup"></a>
## Среда и настройка

Задокументированные здесь запросы и схемы были созданы и протестированы на:
- **Neo4j Ядро**: 2025.10.1 (Enterprise Edition)
- **Cypher Язык**: Cypher 5

Новичкам, желающим настроить среду Neo4j, обратитесь к официальной [Neo4j GraphAcademy](https://graphacademy.neo4j.com/) или [Neo4j Центр развертывания](https://neo4j.com/deployment-center/) для получения руководств по установке (например, Desktop, Docker или AuraDB).

**Требования:**
- Плагин **APOC** (`apoc.load.json` и `apoc.periodic.iterate` используется каждым скриптом импорта).
- Исходящий доступ в Интернет с сервера базы данных. Скрипты загружают JSON непосредственно из `https://raw.githubusercontent.com/Dmitrij1776/theographic-bible-metadata-RU/master/json/`, поэтому при импорте используются последние опубликованные данные ветки `master` этого форка. Чтобы импортировать локальную или закрепленную копию, измените адрес в верхней части каждого скрипта.

<a id="import-instructions"></a>
## Инструкции по импорту

<a id="manual-import"></a>
### Импорт вручную

*Это руководство предназначено для импорта вручную, который предполагает запуск нескольких отдельных файлов.
Для автоматического импорта см. раздел [Автоматический импорт](#automated-import) ниже.*

Чтобы вручную запустить сценарии импорта, **сценарии должны выполняться в следующем определенном порядке.** Хотя порядок файлов *внутри* папки (например, какой тип узла импортируется первым) не имеет значения, **порядок папок имеет решающее значение.**

1. **Схема и индексы**: сначала запустите `neo4j/import/index.cypher`. При этом устанавливаются ограничения и индексы, которые значительно ускоряют последующий импорт данных. **Важно отметить, что при этом также создаются полнотекстовые индексы**, которые обеспечивают расширенные возможности поиска по текстовым полям, таким как имена, описания и текст стихов.
2. **Узлы**: Запустите все сценарии в `neo4j/import/nodes/`. Они создают объекты (Люди, Места, Книги и т. д.), еще не соединяя их.
3. **Взаимосвязи**: Запустите все сценарии в `neo4j/import/relationships/`. Эти сценарии сопоставляют существующие узлы и создают ребра (отношения) между ними.

> **⚠️ Важное примечание**: время ожидания некоторых скриптов импорта может истечь. Запуск с параметром «parallel: false» (настройка по умолчанию в сценариях) снижает вероятность сбоя, но периодические повторные попытки и незначительное устранение неполадок все равно могут потребоваться. Если импорт не удался, повторите неудачный шаг; повторные запуски безопасны, поскольку сценарии используют идемпотентные шаблоны (например, MERGE) и возобновляют работу, заполняя недостающие элементы.

---

<a id="automated-import"></a>
### Автоматический импорт

В качестве альтернативы ручному запуску сценариев Cypher вы можете использовать предоставленный сценарий Python для автоматизации всего процесса импорта. Скрипт находится по адресу `neo4j/import/neo4j_import.py`.

<a id="prerequisites"></a>
#### Предварительные требования

1. **Python 3.7+**: убедитесь, что у вас установлен Python. Вы можете проверить, запустив:
   ```bash
   python --version
   ```

2. **Драйвер Neo4j Python**: Установите официальный драйвер Neo4j:
   ```bash
   pip install neo4j
   ```

3. **Запуск экземпляра Neo4j**: убедитесь, что ваша база данных Neo4j работает и доступна.

<a id="configuration"></a>
#### Конфигурация

Перед запуском сценария откройте `neo4j/import/neo4j_import.py` и обновите параметры подключения в верхней части файла:

```python
DB_PATH = "bolt://localhost:7687"  # Your Neo4j Bolt URI
DB_USER = "neo4j"                   # Your database username
DB_PASSWORD = "ChangeMyPassword"    # Your database password
```

- **DB_PATH**: URI соединения Bolt. Для локальных установок это обычно `bolt://localhost:7687`. Для AuraDB или удаленных экземпляров используйте строку подключения, предоставленную вашей службой Neo4j.
- **DB_USER**: ваше имя пользователя Neo4j (по умолчанию — `neo4j`).
- **DB_PASSWORD**: ваш пароль Neo4j. Замените `"ChangeMyPassword"` своим действительным паролем.

<a id="running-the-script"></a>
#### Запуск сценария

Перейдите в каталог `neo4j/import/` и запустите:

```bash
cd neo4j/import
python neo4j_import.py
```

Сценарий автоматически:
1. Выполнит файл `index.cypher` для создания ограничений и индексов
2. Импортирует все файлы узлов из каталога `nodes/`
3. Импортирует все файлы взаимосвязей из каталога `relationships/`

> **Примечание**. Скрипт выполняет все операции импорта в правильном порядке. Если какой-либо оператор завершится неудачно, он выведет сообщение об ошибке, но продолжит выполнение остальных операторов. При необходимости вы можете безопасно перезапустить скрипт.

---

<a id="graph-data-model"></a>
## Модель данных графа

Сценарии импорта превращают таблицы JSON в связный граф. Ниже под каждой меткой узла перечислены свойства и отношения, которые фактически создают сценарии в `neo4j/import/`. Стрелки (`->`) показывают направление связи.

> **ID:** `id` на каждом узле, кроме `Dictionary`, представляет собой 17-значный идентификатор записи Airtable (например, `recRAcqtgn28zXm1a`). Он соответствует `id` в файлах JSON.
>
> **Годы:** `Person.birthYear` и `deathYear` импортируются как **строки**, а `Event.startDate` — это строковый год или дата. Все они используют ISO 8601 астрономический год после Джонса (`"-4003"` = 4004 г. до н. э.). Используйте `toInteger()` для числовых сравнений. См. [Хронология и даты](chronology-and-dates.md).

<a id="overview"></a>
### Обзор

```
(:Testament)-[:CONTAINS]->(:Division)-[:CONTAINS]->(:Book)-[:CONTAINS]->(:Chapter)-[:CONTAINS]->(:Verse)
(:Testament)-[:CONTAINS]->(:Book)

(:Verse)-[:MENTIONS]->(:Person)          (:Verse)-[:MENTIONS]->(:Place)
(:Verse)-[:DESCRIBES]->(:Event)          (:Person)-[:WROTE]->(:Chapter)

(:Person)-[:CHILD_OF]->(:Person)         (:Person)-[:PARENT_OF]->(:Person)
(:Person)-[:PARTNER_OF]->(:Person)       (:Person)-[:MEMBER_OF]->(:PeopleGroup)
(:Person)-[:BORN_IN]->(:Place)           (:Person)-[:DIED_IN]->(:Place)
(:Place)-[:PART_OF]->(:Place)            (:Place)-[:NEAR]->(:Place)
(:Place)-[:ALIAS_OF]->(:Place)
(:Person)-[:PARTICIPATED_IN]->(:Event)

(:Event)-[:OCCURRED_IN]->(:Place)
(:Event)-[:PRECEEDS]->(:Event)           (:Event)-[:FOLLOWS]->(:Event)

(:Dictionary)   // отдельные записи; связи пока не импортируются
```

---

<a id="node-testament-and-division"></a>
### Узел: `Testament` и `Division`
Группирующие узлы, созданные на основе `books.testament` (например, «Старый Завет») и `books.bookDiv` (например, «Пятикнижие», «Послания Павла»).

**Свойства:** `title`

**Связи:**
- `(:Testament)-[:CONTAINS]->(:Division)`
- `(:Testament)-[:CONTAINS]->(:Book)`
- `(:Division)-[:CONTAINS]->(:Book)`

---

<a id="node-book"></a>
### Узел: `Book`
Одна из 66 книг протестантского канона. Свойство

|  | Исходное поле | Описание |
| :--- | :--- | :--- |
| `id` | `id` | Airtable Идентификатор записи |
| `title` | `bookName` | Полное английское имя, например, «Генезис» |
| `osisRef` | `osisName` | OSIS Аббревиатура, например, «Поколение» |
| `shortName` | `shortName` | Самое короткое сокращение например, "Ge" |
| `slug` | `slug` | URL-адресный ярлык |
| `bookOrder` | `bookOrder` | Канонический порядок (1–66) |

**Связи:**
- `(:Testament)-[:CONTAINS]->(:Book)`
- `(:Division)-[:CONTAINS]->(:Book)`
- `(:Book)-[:CONTAINS]->(:Chapter)`

---

<a id="node-chapter"></a>
### Узел: `Chapter`

| Свойство | Исходное поле | Описание |
| :--- | :--- | :--- |
| `id` | `id` | Airtable Идентификатор записи |
| `osisRef` | `osisRef` | например, "Gen.1" |
| `chapterNum` | `chapterNum` | Номер главы |
| `slug` | `slug` | например, "gen_1" |

**Связи:**
- `(:Book)-[:CONTAINS]->(:Chapter)`
- `(:Chapter)-[:CONTAINS]->(:Verse)`
- `(:Person)-[:WROTE]->(:Chapter)`

---

<a id="node-verse"></a>
### Узел: `Verse`

| Свойство | Исходное поле | Описание |
| :--- | :--- | :--- |
| `id` | `id` | Airtable Идентификатор записи |
| `osisRef` | `osisRef` | например, «Gen.1.1» |
| `verseId` | `verseID` | Сортируемый идентификатор `BBCCCVVV`, например, "01001001" |
| `verseNum` | `verseNum` | Номер стиха (строка) |
| `verseText` | `verseText` | KJV текст |
| `mdText` | `mdText` | KJV Текст со ссылками Markdown на людей и места |

**Связи:**
- `(:Chapter)-[:CONTAINS]->(:Verse)`
- `(:Verse)-[:MENTIONS]->(:Person)`
- `(:Verse)-[:MENTIONS]->(:Place)`
- `(:Verse)-[:DESCRIBES]->(:Event)`

---

<a id="node-person"></a>
### Узел: `Person`

| Свойство | Исходное поле | Описание |
| :--- | :--- | :--- |
| `id` | `id` | Airtable идентификатор записи |
| `personId` | `personID` | Целочисленный идентификатор; также суффикс идентификатора |
| `name` | `name` | Первичное имя KJV |
| `title` | `displayTitle` | Название с неоднозначными значениями, например, «Иосиф (сын Иакова)» |
| `alsoCalled` | `alsoCalled` | Альтернативные имена |
| `gender` | `gender` | «Мужчина» или «Женский» |
| `description` | `dictionaryText` | Текст библейского словаря Истона |
| `birthYear` | `birthYear` | Строка, ISO 8601 год (Джонс) |
| `deathYear` | `deathYear` | Строка, ISO 8601 год (Джонс) |
| `slug` | `slug` | например, "moses_2108" |
| `status` | `status` | Статус проверки записи |

**Связи:**
- `(:Person)-[:CHILD_OF]->(:Person)` и обратный `(:Person)-[:PARENT_OF]->(:Person)`, от `mother`, `father` и `children`
- `(:Person)-[:PARTNER_OF]->(:Person)`, созданные в обоих направлениях
- `(:Person)-[:MEMBER_OF]->(:PeopleGroup)`
- `(:Person)-[:BORN_IN]->(:Place)`
- `(:Person)-[:DIED_IN]->(:Place)`
- `(:Person)-[:PARTICIPATED_IN]->(:Event)`
- `(:Person)-[:WROTE]->(:Chapter)`
- `(:Verse)-[:MENTIONS]->(:Person)`

---

<a id="node-place"></a>
### Узел: `Place`

| Свойство | Поле источника | Описание |
| :--- | :--- | :--- |
| `id` | `id` | Airtable идентификатор записи |
| `placeId` | `placeID` | Целочисленный идентификатор; также суффикс идентификатора |
| `name` | `displayTitle` | Понятное отображаемое имя |
| `latitude` | `latitude` | Строка; наилучшая доступная широта |
| `longitude` | `longitude` | Строка; наилучшая доступная долгота |
| `precision` | `precision` | Примечание о точности геолокации |
| `featureType` | `featureType` | например, «Город», «Регион», «Вода» |
| `description` | `dictionaryText` | Текст библейского словаря Истона |
| `comment` | `comment` | OpenBible.info комментарий |
| `slug` | `slug` | например, "Иерусалим_636" |
| `startYear` | `startYear` | Целое число, ISO 8601 год; устанавливается на места, существовавшие в течение определенного периода времени, например царства |
| `endYear` | `endYear` | Целое число, ISO 8601 год |

**Отношения:**
- `(:Verse)-[:MENTIONS]->(:Place)`
- `(:Event)-[:OCCURRED_IN]->(:Place)`
- `(:Person)-[:BORN_IN]->(:Place)`
- `(:Person)-[:DIED_IN]->(:Place)`
- `(:Place)-[:ALIAS_OF]->(:Place)`, из `canonicalPlace`: эта запись представляет собой другое название этого места (Салем → Иерусалим)
- `(:Place)-[:PART_OF]->(:Place)`, из `partOf`: город на территории своего племени, участок в своем городе, территории в своем королевстве. `startYear` и `endYear` царства датируют ссылку.
- `(:Place)-[:NEAR]->(:Place)`, из `near` (Гефсимания → Иерусалим)

Пример: каждое место на Севере Королевство с датами царства.

```cypher
MATCH (p:Place)-[:PART_OF*1..2]->(k:Place {name: "Северное царство Израиля"})
RETURN p.name, k.startYear, k.endYear
```

---

<a id="node-event"></a>
### Узел: `Event`
Событие на временной шкале Theographic. Даты следуют за доктором Флойдом Ноленом Джонсом; см. [Хронология и даты](chronology-and-dates.md).

| Свойство | Исходное поле | Описание |
| :--- | :--- | :--- |
| `id` | `id` | Airtable Идентификатор записи |
| `eventID` | `eventID` | Целочисленный идентификатор |
| `title` | `title` | Название события |
| `startDate` | `startDate` | ISO 8601 астрономический год или дата (строка) |
| `duration` | `duration` | например, "7D", "40Y" |
| `sortKey` | `sortKey` | Плавающее число для хронологического порядка |

**Связи:**
- `(:Event)-[:PRECEEDS]->(:Event)` и `(:Event)-[:FOLLOWS]->(:Event)`, из `predecessor`. Оба обладают свойствами `lag` и `lagType`. *(Тип связи в сценариях импорта пишется как `PRECEEDS`.) *
- `(:Event)-[:OCCURRED_IN]->(:Place)`, созданный на основе `events.places (from verses)` и `places.eventsHere`
- `(:Person)-[:PARTICIPATED_IN]->(:Event)`
- `(:Verse)-[:DESCRIBES]->(:Event)`

---

<a id="node-peoplegroup"></a>
### Узел: `PeopleGroup`

| Свойство | Исходное поле | Описание |
| :--- | :--- | :--- |
| `id` | `id` | Airtable Идентификатор записи |
| `name` | `groupName` | например, «Апостолы (Одиннадцать)» |

**Связи:**
- `(:Person)-[:MEMBER_OF]->(:PeopleGroup)`

---

<a id="node-dictionary"></a>
### Узел: `Dictionary`
Запись из Библейского словаря Истона.

| Свойство | Исходное поле | Описание |
| :--- | :--- | :--- |
| `id` | `termID` | Позиция в исходном XML, например, «а-p1.11». *(Сценарий импорта перезаписывает идентификатор записи Airtable на `termID`.)* |
| `term` | `termLabel` | Заголовок словаря |
| `dictText` | `dictText` | Текст определения |

**Связи:** Ни один из них пока не импортирован. Чтобы связать записи с людьми и местами, используйте `easton.personLookup`/`easton.placeLookup` в JSON или `Person.description`/`Place.description` в графе.

---

<a id="example-queries"></a>
## Примеры запросов

В этом разделе показаны примеры использования графика.

Примеры рассчитаны на импорт данных этого форка. Таблицы ответов ниже служат иллюстрацией формата; состав результатов и оценки поиска могут отличаться.

<a id="1-ancestry--family-trees"></a>
### 1. Родословная и семейные древа
**Найдите отца и деда царя Давида:**
```cypher
MATCH (david:Person {name: "Давид"})-[:CHILD_OF]->(father)-[:CHILD_OF]->(grandfather)
RETURN father.name, grandfather.name
```

**Найти братьев и сестер Моисея:**
```cypher
MATCH (p1:Person)-[:CHILD_OF]->(parent)<-[:CHILD_OF]-(p2:Person)
WHERE p1.name = "Моисей" AND p1 <> p2
RETURN DISTINCT p2.name AS Sibling
```

<a id="2-geography--events"></a>
### 2. География и события
**Найти все события, произошедшие в Иерусалиме:**
```cypher
MATCH (e:Event)-[:OCCURRED_IN]->(p:Place {name: "Иерусалим"})
RETURN e.title, e.startDate
ORDER BY e.sortKey
```

**Найти место, где родился Павел:**
```cypher
MATCH (paul:Person {name: "Павел"})-[:BORN_IN]->(p:Place)
RETURN paul.name, p.name, p.latitude, p.longitude;
```

<a id="3-eventstimeline-analysis"></a>
### 3. Анализ событий/хронологии
**Найти в каких событиях участвовал Моисей:**
```cypher
MATCH (p:Person {name: "Моисей"})-[:PARTICIPATED_IN]->(e:Event)
RETURN e.title, e.startDate
ORDER BY e.sortKey ASC
LIMIT 10
```

**Найдите участников события «Начало великого потопа»:**
```cypher
MATCH (e:Event {title: "Начало великого потопа"})<-[:PARTICIPATED_IN]-(p:Person)
RETURN p.name
```

<a id="4-full-text-search"></a>
### 4. Полнотекстовый поиск
Если во время установки вы запустили файл `index.cypher`, у вас есть доступ к мощным возможностям полнотекстового поиска. Это позволяет вам делать такие вещи, как:
- **Фразовый поиск**: находите точные фразы, например «Река Египта».
- **Логический поиск**: Объедините обязательные/необязательные/исключенные условия с помощью операторов Lucene, таких как И, ИЛИ и НЕ.
- **Поиск по близости**: найдите слова, которые находятся рядом друг с другом (например, «любовь» в пределах 5 слов от «ненависть»).
- **Поиск по полям**: поиск по конкретным свойствам (например, `title:пророк`).
- **Поиск по диапазону**: поиск терминов в пределах лексического диапазона (например, `title:[брат TO царь]`).
- **Взвешенный поиск (повышение)**: повышение релевантности определенных терминов или полей (например, `title:царь AND title:Израиль^2`).

Результаты будут ранжированы по тому, насколько хорошо они соответствуют запросу.

**Пример 1: Логический поиск**

Найдите людей, связанных как с терминами «Пророк», так и с «Судья».
```cypher
CALL db.index.fulltext.queryNodes("person_fulltext", "пророк AND судья")
YIELD node, score 
RETURN node.name, node.title, score LIMIT 5;
```

**Возвращает:**
<!-- The weird <span></span> wrapper around the "." is to stop github from automatically making it into a hyperlink. -->
| узел<span>.</span>имя | node.title | оценка |
| :--- | :--- | :--- |
| Иисус | Иисус Христос | 2.17 |
| Самуил | Самуил | 1.74 |

**Пример 2: Поиск по близости**

Найдите стихи, в которых есть слова "любовь" и «ненависть» появляются в пределах 5 слов друг от друга.
```cypher
CALL db.index.fulltext.queryNodes("verse_fulltext", "\"любовь ненависть\"~5")
YIELD node, score 
RETURN node.osisRef, node.verseText, score LIMIT 3;
```

**Возврат:**
| node.osisRef | node.verseText | счет |
| :--- | :--- | :--- |
| Ps.97.10 | Любящие Господа ненавидят зло... | 2.38 |
| Prov.8.36 | ...все ненавидящие меня любят смерть. | 2.30 |
| Matt.5.43 | ...возлюби ближнего твоего и возненавидь врага твоего. | 2.30 |

**Пример 3: Поиск по полям**

Искать только в пределах свойства `title` по запросу «Король».
```cypher
CALL db.index.fulltext.queryNodes("person_fulltext", "title:царь")
YIELD node, score 
RETURN node.name, node.title, score LIMIT 3;
```

**Возврат:**
| node.name | node.title | оценка |
| :--- | :--- | :--- |
| Авимелех | Авимелех (царь Герара) | 1.50 |
| Ариох | Ариох (король Элласара) | 1.50 |
| Джабин | Джабин (царь Хацора) | 1.50 |

**Пример 4: Поиск диапазона**

Найдите людей, чей `title` содержит слово между «царь» и «родственник» в алфавитном порядке.
```cypher
CALL db.index.fulltext.queryNodes("person_fulltext", "title:[брат TO царь]")
YIELD node, score
RETURN node.title, score LIMIT 3;
```

Для числовых диапазонов, таких как годы, используйте обычное предложение `WHERE` вместо полнотекстового индекса. Люди, родившиеся между 1100 и 1000 годами до нашей эры (от ISO от `-1099` до `-999`):
```cypher
MATCH (p:Person)
WHERE p.birthYear IS NOT NULL
  AND toInteger(p.birthYear) >= -1099 AND toInteger(p.birthYear) <= -999
RETURN p.title, p.birthYear
ORDER BY toInteger(p.birthYear);
```

**Пример 5: Взвешенный поиск (повышение)**

Найдите несколько фигур по имени Иосиф, но упорядочите их в зависимости от того, содержит ли их титул слово «сын» или нет.
```cypher
CALL db.index.fulltext.queryNodes(
  "person_fulltext",
  'name:иосиф^3, title:"сын"^2'
)
YIELD node, score
RETURN node.name, node.title, score ORDER BY score DESC LIMIT 4;
```

**Возвращает:**
<!-- The weird <span></span> wrapper around the "." is to stop github from automatically making it into a hyperlink. -->

| node<span>.</span>имя | node.title | оценка |
| :--- | :--- | :--- |
| Иосиф | Иосиф (сын Иакова) | 11.35 |
| Иосиф | Иосиф (сын Асаф) | 11.35 |
| Иосиф | Иосиф (сын Иуды) | 11.35 |
| Иосиф | Иосиф | 7.86 |

<a id="helpful-resources"></a>
## Полезные ресурсы

- [Neo4j GraphAcademy](https://graphacademy.neo4j.com/): бесплатные курсы, включая введение в Neo4j и Cypher
- [Шпаргалка по Cypher](https://neo4j.com/docs/cypher-manual/current/cheat-sheet/)
- [Синтаксис полнотекстового индексного запроса](https://neo4j.com/docs/cypher-manual/current/indexes/semantic-indexes/full-text-indexes/)
- [Песочница Neo4j](https://neo4j.com/sandbox/): бесплатные временные размещенные базы данных с примерами использования
