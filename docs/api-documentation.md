<a id="theographic-bible-metadata-graphql-api"></a>
# Theographic Метаданные Библии GraphQL API

GraphQL API, доступный только для чтения, поверх файлов JSON в этом репозитории. Он охватывает книги, главы, стихи, людей, места, события, группы людей и статьи Библейского словаря Истона. Исходный код находится в [`api/`](../api) и работает как бессерверная функция Netlify.

Публичный набор данных этого форка содержит только метаданные: поля verseText, mdText, richText и bkiMarkup намеренно пусты. Текст БКИ необходимо подключать отдельно по ссылке OSIS.

Указанный ниже публичный адрес относится к исходному англоязычному проекту. Примеры с русскими значениями предназначены для API, развернутого с данными этого форка.

<a id="endpoint"></a>
## Конечная точка

| | |
|---|---|
| **URL** | `https://theographic-api.netlify.app/api/graphql` |
| **Метод** | `POST`, с `Content-Type: application/json` и телом `{"query": "..."}` |
| **Проводник** | Откройте URL-адрес в браузере для проводника Apollo Sandbox |
| **Auth** | Нет |

Пример запроса к локально запущенному API:

```bash
curl -s http://localhost:8888/api/graphql \
  -H 'Content-Type: application/json' \
  -d '{"query":"{ people(where: { name: { eq: \"Моисей\" } }) { name birthYear deathYear } }"}'
```

Развернутый API обслуживает JSON, включенный при сборке, поэтому может отставать от файлов репозитория до следующего развертывания.

<a id="queries"></a>
## Запросы

Каждый запрос коллекции принимает одни и те же три необязательных аргумента:

| Аргумент | Описание |
|---|---|
| `where` | Объект фильтра. Все условия объединяются оператором AND. |
| `limit` | Максимальное количество возвращаемых записей. |
| `offset` | Количество записей, которые необходимо пропустить при нумерации страниц. |

| Запрос | Возвращает | Фильтруемые поля (`where`) |
|---|---|---|
| `books` | `[Book]` | `id`, `bookName`, `osisName`, `shortName`, `testament`, `bookDiv`, `bookOrder`, `chapterCount`, `verseCount`, `slug`, `linkedPeopleCount`, `linkedPlacesCount` |
| `chapters` | `[Chapter]` | `id`, `osisRef`, `slug`, `chapterNum`, `peopleCount`, `placesCount`, `writerCount`, `linkedPeopleCount`, `linkedPlacesCount` |
| `verses` | `[Verse]` | `id`, `osisRef`, `verseText`, `yearNum`, `peopleCount`, `status` |
| `people` | `[Person]` | `id`, `name`, `displayTitle`, `personLookup`, `gender`, `slug`, `alsoCalled`, `alphaGroup`, `status`, `ambiguous`, `isProperName`, `verseCount`, `minYear`, `maxYear` |
| `places` | `[Place]` | `id`, `kjvName`, `esvName`, `displayTitle`, `placeLookup`, `featureType`, `featureSubType`, `slug`, `alphaGroup`, `ambiguous`, `verseCount` |
| `events` | `[Event]` | `id`, `title`, `notes`, `startDate`, `duration`, `lagType`, `rangeFlag`, `eventID`, `sortKey` |
| `peopleGroups` | `[PeopleGroup]` | `id`, `groupName` |
| `easton` | `[Easton]` | `id`, `termLabel`, `dictLookup`, `matchType`, `dictText` |

### Счетчики связанных объектов

Для книг и глав используйте `linkedPeopleCount` и `linkedPlacesCount`: число различных ID людей и мест, которые связаны со стихами. Один ID учитывается один раз в пределах книги или главы, даже если упоминаний несколько. Это число связей в текущей базе, а не утверждение о полном списке имен в тексте. Исходные `peopleCount`, `placeCount` (книги) и `placesCount` (главы) сохранены для совместимости. В книгах старые счетчики совпадают с суммой старых счетчиков по главам.

<a id="filter-operators"></a>
### Операторы фильтра

| Тип поля | Операторы |
|---|---|
| Строка | `eq` (точное, с учетом регистра), `contains` (подстрока без учета регистра) |
| Int / Float | `eq`, `gte`, `lte` |
| Boolean | `eq` |

<a id="search-queries"></a>
### Поисковые запросы

| Запрос | Соответствует (подстрока без учета регистра) |
|---|---|
| `searchVerses(input: String!)` | `osisRef` или `verseText`, если текст подключен отдельно. Используйте форму OSIS: `"John.3.16"`, а не `"John 3:16"`. |
| `searchPeople(input: String!)` | `name`, `alsoCalled` или `personLookup` |
| `searchPlaces(input: String!)` | `kjvName`, `displayTitle`, `placeLookup` или `aliases` |

Поиск — это поиск по подстроке, а не ранжированный полнотекстовый поиск, поэтому `searchVerses(input: "Gen.1.1")` также возвращает от `Gen.1.10` до `Gen.1.19`. Для ранжированного полнотекстового поиска используйте [импорт Neo4j](neo4j-graph-documentation.md).

<a id="relationships"></a>
### Отношения

Поля ссылок разрешаются в полные объекты, поэтому запросы могут перемещаться по графу. Например: `Person.father`, `mother`, `children`, `siblings`, `partners`, `memberOf`, `birthPlace`, `deathPlace` и `verses`; `Verse.people`, `places` и `book`; `Event.participants`, `locations`, `verses` и `predecessor`; `Place.canonicalPlace`, `otherNames`, `partOf`, `parts`, `near` и `nearby` (с `startYear` / `endYear` в царствах). Вложенные списки не принимают `where`/`limit`. Чтобы ответы были небольшими, разбивайте их на страницы на верхнем уровне.

Для семейных древ сохраняйте квалификацию `fatherRelationType` и ссылки `fatherRelationRefs`: например, Иосиф — земной, не биологический отец Иисуса; отсутствие уточнения не доказывает биологическое родство.

Для географических записей поля `canonicalPlaceBasis` и `canonicalPlaceRefs` показывают, на чем основано отождествление. Историческое соответствие или контекст не следует отображать как прямое библейское утверждение.

В проводнике отображается полная схема с описанием каждого поля.

<a id="examples"></a>
## Примеры

<a id="new-testament-books"></a>
### Книги Нового Завета
```graphql
{
  books(where: { testament: { eq: "Новый Завет" } }) {
    bookName
    chapterCount
    verseCount
  }
}
```

<a id="a-verse-by-reference"></a>
### Стих по ссылке
```graphql
{
  verses(where: { osisRef: { eq: "John.3.16" } }) {
    osisRef
    people { name }
    places { kjvName }
  }
}
```

<a id="a-person-with-family-and-birthplace"></a>
### Человек с семьей и местом рождения
```graphql
{
  people(where: { slug: { eq: "paul_2479" } }) {
    displayTitle
    birthPlace { kjvName latitude longitude }
    father { name }
    fatherRelationType
    fatherRelationRefs
    verses { osisRef }
  }
}
```

<a id="events-in-a-date-range-in-timeline-order"></a>
### События в диапазоне дат, в порядке временной шкалы
```graphql
{
  events(where: { sortKey: { gte: -1100, lte: -1000 } }) {
    title
    startDate
    duration
    participants { name }
    locations { kjvName }
  }
}
```

<a id="paginating-through-verses"></a>
### Разбивка стихов по страницам
```graphql
{
  verses(limit: 1000, offset: 2000) { osisRef peopleCount }
}
```

<a id="dates-and-year-numbering"></a>
## Даты и нумерация года

Даты соответствуют хронологии доктора Флойда Нолена Джонса. В поле каждого года используется **ISO 8601 астрономический год**, поэтому `-4003` — это 4004 г. до н. э., `0` — 1 г. до н. э., а `30` — 30 г. н. э.:

| Поле | Тип | Пример |
|---|---|---|
| `Event.startDate` | Строка | `"-4003"` или дата `YYYY-MM-DD`, например `"0030-04-04"` |
| `Event.sortKey` | Float | `-4002.98998999` |
| `Person.birthYear`, `Person.deathYear` | Int | Моисей: `-1570`, `-1451` |
| `Verse.yearNum` | Int | `Gen.1.1`: `-4003` (Ашер, через *Сокровищницу знаний Священных Писаний*) |

Год до нашей эры = `1 - value` для значений ≤ 0. См. [Хронология и Даты](chronology-and-dates.md).

<a id="limits"></a>
## Ограничения

- **Размер ответа:** Функции Netlify возвращают не более 6 МБ. Запрос всех стихов со связанными объектами может превысить этот предел (HTTP 502). Всегда используйте `limit`/`offset` с `verses`.
- **Ограничения скорости:** API работает с использованием квот функций Netlify, которые не имеют опубликованного ограничения скорости для каждого клиента. Для интенсивного или массового использования загрузите [файлы JSON](../json) напрямую.

<a id="running-locally"></a>
## При локальном запуске

```bash
cd api
npm install
npm start
```

`npm start` запускает `netlify dev`, который выполняет функцию `http://localhost:8888/.netlify/functions/graphql` (также маршрутизируется по `/api/graphql`). Он читает JSON из каталога `json/` репозитория.

```bash
npm test
```

Запускает тесты из `api/tests/` непосредственно против локального обработчика и JSON; отдельный сервер не нужен. Для проверки развернутого API задайте его адрес переменной `API_URL`.

<a id="deploying"></a>
## Развертывание

Сайт в `api/` развертывается в Netlify. `api/netlify.toml` копирует `../json` в пакет функций во время сборки и направляет `/api/graphql` в функцию.

<a id="support"></a>
## Поддержка

При возникновении ошибок или вопросов [откройте проблему](https://github.com/robertrouse/theographic-bible-metadata/issues).
