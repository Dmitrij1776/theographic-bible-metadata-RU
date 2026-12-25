const { ApolloServer } = require('@apollo/server');
const { ApolloServerPluginLandingPageLocalDefault } = require('@apollo/server/plugin/landingPage/default');
const { gql } = require('graphql-tag');
const fs = require('fs');
const path = require('path');

const typeDefs = gql`
  # ── Типы входных данных фильтра ───────────────────────────────────────────────────

  """
  Фильтрация строкового поля. Все указанные подполя объединяются с логикой AND.
  """
  input StringFilter {
    "Точное совпадение с учетом регистра. Пример: { eq: \\"Генезис\\" }"
    eq: String
    "Соответствие подстроки без учета регистра. Пример: { contains: \\"самуил\\" }"
    contains: String
  }

  """
  Фильтрация целочисленного поля. Все указанные подполя объединяются с логикой AND.
  """
  input IntFilter {
    "Точное совпадение. Пример: { eq: 1 }"
    eq: Int
    "Больше или равно. Пример: { gte: 100 }"
    gte: Int
    "Меньше или равно. Пример: { lte: 500 }"
    lte: Int
  }

  """
  Фильтрация логического поля.
  """
  input BooleanFilter {
    "Точное совпадение. Пример: { eq: true }"
    eq: Boolean
  }

  """
  Аргументы фильтра для запроса книг. Все поля объединены логикой AND.

  Примеры:
  – Книги Нового Завета: { testament: { eq: "Новый Завет" } }
  – Книги со словом «Самуил» в названии: { bookName: { contains: "самуил" } }
  — Первые пять книг: { bookOrder: { gte: 1, lte: 5 } }
  """
  input BookFilter {
    "Фильтровать по записи ID"
    id: StringFilter
    "Полное название книги: например, \\"Генезис\\", \\"Откровение\\""
    bookName: StringFilter
    "OSIS сокращение, например, \\"Gen\\", \\"Rev\\""
    osisName: StringFilter
    "Сокращенное имя"
    shortName: StringFilter
    "Каноническое подразделение: \\"Старый Завет\\" или \\"Новый Завет\\""
    testament: StringFilter
    "Канонический раздел: \\"Пятикнижие\\", \\"Евангелия\\", \\"Послания\\" и т. д."
    bookDiv: StringFilter
    "Канонический порядок (1 = Генезис, 66 = Откровение)"
    bookOrder: IntFilter
    "Количество глав в книге"
    chapterCount: IntFilter
    "Общее количество стихов в книге"
    verseCount: IntFilter
    "идентификатор для URL, например, \\"gen\\", \\"rev\\""
    slug: StringFilter
    "Число уникальных связанных ID людей"
    linkedPeopleCount: IntFilter
    "Число уникальных связанных ID мест"
    linkedPlacesCount: IntFilter
  }

  """
  Аргументы фильтра для запроса глав. Все поля объединены логикой AND.

  Примеры:
  — Все главы книги Генезис: { osisRef: { contains: "Gen" } }
  — Глава 1 любой книги: { chapterNum: { eq: 1 } }
  — Главы с большим количеством связанных людей: { linkedPeopleCount: { gte: 50 } }
  """
  input ChapterFilter {
    "Фильтр по записи ID"
    id: StringFilter
    "OSIS, ссылка, например, \\"Gen.1\\", \\"John.3\\""
    osisRef: StringFilter
    "идентификатор для URL, например, \\"gen_1\\""
    slug: StringFilter
    "Номер главы в книге"
    chapterNum: IntFilter
    "Исходный счетчик людей Theographic; не число уникальных связанных ID"
    peopleCount: IntFilter
    "Исходный счетчик мест Theographic; не число уникальных связанных ID"
    placesCount: IntFilter
    "Число авторов, приписываемых этой главе"
    writerCount: IntFilter
    "Число уникальных связанных ID людей"
    linkedPeopleCount: IntFilter
    "Число уникальных связанных ID мест"
    linkedPlacesCount: IntFilter
  }

  """
  Аргументы фильтра для запроса стихов. Все поля объединены логикой AND.

  Примеры:
  – Конкретный стих: { osisRef: { eq: "Gen.1.1" } }
  – Стихи периода служения Нового Завета: { yearNum: { gte: 30, lte: 33 } }
  – Поле verseText доступно для совместимости; в публичной базе текст стихов отсутствует.
  """
  input VerseFilter {
    "Фильтрация по записи ID"
    id: StringFilter
    "OSIS ссылка, например, \\"Gen.1.1\\", \\"John.3.16\\""
    osisRef: StringFilter
    "Поиск по тексту стиха, если он предоставлен отдельно; в публичной базе текст пуст"
    verseText: StringFilter
    "Приблизительный год стиха (даты Ашера взяты из Сокровищницы знаний Священных Писаний); ISO 8601 астрономический год, например, -4003 = 4004 г. до н. э."
    yearNum: IntFilter
    "Число людей, упомянутых в этом стихе"
    peopleCount: IntFilter
    "Статус публикации: \\"publish\\" или \\"draft\\""
    status: StringFilter
  }

  """
  Аргументы фильтра для запроса людей. Все поля объединены логикой AND.

  Примеры:
  – Все женщины: { gender: { eq: "Женский" } }
  – Люди по имени Мэри: { name: { contains: "mary" } }
  – Основные фигуры: { verseCount: { gte: 200 } }
  – По идентификатору: { slug: { eq: "moses_2108" } }
  """
  input PersonFilter {
    "Фильтровать по записи ID"
    id: StringFilter
    "Основное имя, например, \\"Моисей\\", \\"Мария\\""
    name: StringFilter
    "Отображаемый заголовок (может включать в себя пояснения, например, \\"Мария Магдалина\\")"
    displayTitle: StringFilter
    "Внутренний ключ поиска, например, \\"moses_2108\\""
    personLookup: StringFilter
    "Пол: \\"Мужской\\" или \\"Женский\\""
    gender: StringFilter
    "идентификатор для URL"
    slug: StringFilter
    "Альтернативные имена или титулы, которые этот человек известен под"
    alsoCalled: StringFilter
    "Буква алфавитной группировки"
    alphaGroup: StringFilter
    "Статус записи"
    status: StringFilter
    "Является ли личность этого человека спорной или неясной"
    ambiguous: BooleanFilter
    "Является ли это именем собственным (а не титулом или ролью)"
    isProperName: BooleanFilter
    "Количество стихов, в которых этот человек появляется в"
    verseCount: IntFilter
    "Самый ранний предполагаемый год деятельности (отрицательный = BC)"
    minYear: IntFilter
    "Последний предполагаемый год деятельности (отрицательный = BC)"
    maxYear: IntFilter
  }

  """
  Фильтрация аргументов для запроса мест. Все поля объединены логикой AND.

  Примеры:
  – Реки и моря: { featureType: { eq: "Водный объект" } }
  – Места с Иорданией в названии: { kjvName: { contains: "jordan" } }
  – Точное совпадение: { kjvName: { eq: "Иерусалим" } }
  – Основные местоположения: { verseCount: { gte: 400 } }
  """
  input PlaceFilter {
    "Фильтровать по записи ID"
    id: StringFilter
    "KJV название места, например, \\"Иерусалим\\", \\"Египет\\""
    kjvName: StringFilter
    "Название места ESV (может отличаться от KJV)"
    esvName: StringFilter
    "Отображаемый заголовок (может включать значения неоднозначности)"
    displayTitle: StringFilter
    "Внутренний ключ поиска, например, \\"jerusalem_1\\""
    placeLookup: StringFilter
    "Тип географического объекта: \\"Город\\", \\"Водный объект\\", \\"Гора\\", \\"Регион\\", \\"Страна\\" и т. д."
    featureType: StringFilter
    "Более конкретный подтип объекта"
    featureSubType: StringFilter
    "идентификатор для URL"
    slug: StringFilter
    "Буква алфавитной группировки"
    alphaGroup: StringFilter
    "Выведен из эксплуатации 13 октября 2026 г. для мест; ничего не соответствует, если данные больше не содержат этого"
    status: StringFilter
    "Оспаривается ли идентификация этого места"
    ambiguous: BooleanFilter
    "Количество стихов, в которых упоминается это место"
    verseCount: IntFilter
  }

  """
  Аргументы фильтра для запроса событий. Все поля объединены логикой AND.

  Примеры:
  — События о создании: { title: { contains: "creation" } }
  — Конкретное событие: { eventID: { eq: 1 } }
  — События во временном диапазоне (BC): { sortKey: { gte: -1000, lte: -900 } }
  — Точное название: { title: { eq: "Exodus from Египет" } }
  """
  input EventFilter {
    "Фильтровать по записи ID"
    id: StringFilter
    "Название события, например, \\"Сотворение всего\\""
    title: StringFilter
    "Дополнительные примечания о событии"
    notes: StringFilter
    "Строка даты начала (может быть номером года в виде строки)"
    startDate: StringFilter
    "Строка продолжительности, например, \\"7D\\" (7 дней), \\"40Y\\" (40 лет)"
    duration: StringFilter
    "Тип временной задержки: \\"YR\\", \\"DAY\\" и т. д."
    lagType: StringFilter
    "Охватывает ли это событие диапазон времени, а не точку."
    rangeFlag: BooleanFilter
    "Последовательное событие ID Номер"
    eventID: IntFilter
    "Числовой ключ сортировки, представляющий приблизительный год (отрицательный = BC). Используйте gte/lte для временных диапазонов."
    sortKey: IntFilter
  }

  """
  Аргументы фильтра для запроса PeopleGroups. Все поля объединены логикой AND.

  Примеры:
  — Точная группа: { groupName: { eq: "Племя Левия" } }
  — Все племена: { groupName: { contains: "племя" } }
  """
  input PeopleGroupFilter {
    "Фильтровать по записи ID"
    id: StringFilter
    "Имя группы, например, \\"Племя Левия\\", \\"Апостолы\\""
    groupName: StringFilter
  }

  """
  Аргументы фильтра для запроса Easton. Все поля объединены логикой AND.

  Примеры:
  – отдельная запись: { termLabel: { eq: "Аарон" } }
  – только записи о людях: { matchType: { eq: "person" } }
  – записи, упоминающие Иерусалим: { dictText: { contains: "Иерусалим" } }
  """
  input EastonFilter {
    "Фильтровать по записи ID"
    id: StringFilter
    "Метка термина словаря, например, \\"Аарон\\", \\"Крещение\\""
    termLabel: StringFilter
    "Ключ поиска по словарю"
    dictLookup: StringFilter
    "Тип соответствия: \\"person\\", \\"place\\" или \\"unmatched\\""
    matchType: StringFilter
    "Поиск подстроки без учета регистра в тексте определения"
    dictText: StringFilter
  }

  # ── Основные типы ─────────────────────────────────────────────────────────────

  """
  Книга Библии. Содержит метаданные, канонический порядок и ссылки на
  , его главы, стихи, авторов и места, где он был написан.
  """
  type Book {
    "Уникальная запись ID"
    id: String!
    "OSIS Стандартное сокращение например, \\"Gen\\", \\"Matt\\""
    osisName: String
    "Полное название книги: например, \\"Генезис\\", \\"Матфей\\""
    bookName: String
    "Количество глав в этой книге"
    chapterCount: Int
    "Канонический раздел, например, \\"Пятикнижие\\", \\"Евангелия\\", \\"Послания\\""
    bookDiv: String
    "Короткое сокращение например, \\"Ge\\", \\"Mt\\""
    shortName: String
    "Канонический порядок (1 = Генезис, 66 = Откровение)"
    bookOrder: Int
    "Все стихи в этой книге"
    verses: [Verse]
    "Предполагаемый год(а) написания книги"
    yearWritten: [String]
    "Место(а), где была написана книга"
    placeWritten: [Place]
    "Общее количество стихов в этой книге"
    verseCount: Int
    "Все главы в этой книге"
    chapters: [Chapter]
    "Приписанный автор(ы) этой книги"
    writers: [Person]
    "\\"Старый Завет\\" или \\"Новый Завет\\""
    testament: String
    "идентификатор для URL, например, \\"gen\\", \\"matt\\""
    slug: String
    "Исходный счетчик людей Theographic; не число уникальных связанных ID"
    peopleCount: Int
    "Исходный счетчик мест Theographic; не число уникальных связанных ID"
    placeCount: Int
    "Число уникальных ID людей, связанных со стихами"
    linkedPeopleCount: Int!
    "Число уникальных ID мест, связанных со стихами"
    linkedPlacesCount: Int!
  }

  """
  Отдельная глава в книге Библии.
  """
  type Chapter {
    "Уникальная запись ID"
    id: String!
    "Ссылка OSIS, например, \\"Gen.1\\", \\"John.3\\""
    osisRef: String
    "Книга, которой принадлежит эта глава"
    book: [Book]
    "Номер главы в книге"
    chapterNum: Int
    "Указанный автор(ы) этой главы"
    writer: [Person]
    "Все стихи в этой главе"
    verses: [Verse]
    "идентификатор для URL, например, \\"gen_1\\""
    slug: String
    "Исходный счетчик людей Theographic; не число уникальных связанных ID"
    peopleCount: Int
    "Исходный счетчик мест Theographic; не число уникальных связанных ID"
    placesCount: Int
    "Временная метка последнего изменения"
    modified: String
    "Число авторов, приписываемых этой главе"
    writerCount: Int
    "Число уникальных ID людей, связанных со стихами"
    linkedPeopleCount: Int!
    "Число уникальных ID мест, связанных со стихами"
    linkedPlacesCount: Int!
  }

  """
  Один стих Библии, включая его текст и все связанные объекты
  (люди, места, события, группы).
  """
  type Verse {
    "Уникальная запись ID"
    id: String!
    "Ссылка OSIS, например, \\"Gen.1.1\\", \\"John.3.16\\""
    osisRef: String
    "Номер стиха в главе"
    verseNum: String
    "Текст стиха; в публичной выгрузке намеренно пуст"
    verseText: String
    "Книга, которой принадлежит этот стих"
    book: [Book]
    "Люди, упомянутые или упомянутые в этом стихе"
    people: [Person]
    "Количество людей, упомянутых в этом стихе"
    peopleCount: Int
    "Места, упомянутые или упомянутые в этом стихе"
    places: [Place]
    "Количество мест, упомянутых в этом стихе"
    placesCount: Int
    "Приблизительный год стиха (даты Ашера взяты из Сокровищницы знаний Священного Писания); ISO 8601 астрономический год, например, -4003 = 4004 г. до н. э."
    yearNum: Int
    "Группы людей, упомянутые в этом стихе"
    peopleGroups: [PeopleGroup]
    "Глава, в которой этот стих принадлежит"
    chapter: [Chapter]
    "Статус публикации: \\"publish\\" или \\"draft\\""
    status: String
    "Текст стиха со ссылками Markdown; в публичной выгрузке намеренно пуст"
    mdText: String
    "Форматированный текст стиха; в публичной выгрузке намеренно пуст"
    richText: String
    "Устаревший стих ID строка"
    verseID: String
    "Временная метка последнего изменения"
    modified: String
    "Библейские события, включающие этот стих."
    event: [Event]
  }

  """
  Библейский человек, включая биографические данные, семейные отношения,
  и ссылки на стихи, группы, места и события.
  """
  type Person {
    "Уникальная запись ID"
    id: String!
    "Внутренний ключ поиска, например, \\"moses_2108\\""
    personLookup: String
    "Последовательное лицо ID Номер"
    personID: Int
    "Основное имя, например, \\"Моисей\\", \\"Мария\\""
    name: String
    "Фамилия или фамилия, если применимо"
    surname: String
    "Является ли это именем собственным (а не титулом или коллективной ролью)"
    isProperName: Boolean
    "\\"Мужской\\" или \\"Женский\\""
    gender: String
    """
    Предполагаемый год рождения, следуя хронологии доктора Флойда Нолена Джонса (например,-1573).

    ISO 8601 нумерация астрономического года, такая же, как Event.startDate: 0 = 1 до н.э.,
    -1573 = 1574 до н.э., -4003 = 4004 до н.э. Положительные значения соответствуют годам нашей эры (например, 30 = 30 года нашей эры).
    """
    birthYear: Int
    """
    Предполагаемый год смерти, такой же, как и год рождения (например, -1014 = 1015 до н.э.).
    Положительные значения соответствуют годам нашей эры (например, 96 = 96 года нашей эры).
    """
    deathYear: Int
    "Группы людей, к которым принадлежит этот человек (племена, нации, секты и т. д.)"
    memberOf: [PeopleGroup]
    "Место(а), где этот человек родился"
    birthPlace: [Place]
    "Место(а), где этот человек умер"
    deathPlace: [Place]
    "URL к записи внешнего словаря"
    dictionaryLink: String
    "Текст записи внешнего словаря"
    dictionaryText: String
    "Строка устаревших событий"
    events: String
    "Количество стихов, в которых этот человек появляется в"
    verseCount: Int
    "Все стихи, в которых этот человек появляется в"
    verses: [Verse]
    "Полные братья и сестры (один и тот же отец и мать)"
    siblings: [Person]
    "Сводные братья и сестры с одной матерью"
    halfSiblingsSameMother: [Person]
    "Сводные братья и сестры с одним отцом"
    halfSiblingsSameFather: [Person]
    "Главы, приписываемые этому человеку как писателю"
    chaptersWritten: [Chapter]
    "Мать этого человека"
    mother: [Person]
    "Отец этого человека; характер связи уточняется в fatherRelationType, если он известен"
    father: [Person]
    "Уточнение небуквального или предполагаемого отцовства; null не доказывает биологическое родство"
    fatherRelationType: String
    "Ссылки OSIS, разделенные запятыми, в обоснование уточнения связи"
    fatherRelationRefs: String
    "Дети этого человека"
    children: [Person]
    "Самый ранний предполагаемый год деятельности (отрицательный = BC)"
    minYear: Int
    "Последний предполагаемый год деятельности (отрицательный = BC)"
    maxYear: Int
    "Отображаемый заголовок, может включать в себя значения"
    displayTitle: String
    "Статус записи"
    status: String
    "Буква алфавитной группировки"
    alphaGroup: String
    "идентификатор для URL, например, \\"moses_2108\\""
    slug: String
    "Супруги или партнеры"
    partners: [Person]
    "Альтернативные имена или титулы, которые этот человек также известен под"
    alsoCalled: String
    "Является ли личность этого человека спорной или неясной"
    ambiguous: Boolean
    "Записи библейского словаря Истона, связанные с этим человеком"
    eastons: [Easton]
    "Фрагменты словарного текста"
    dictText: [String]
    "Последний измененная временная метка"
    modified: String
    "События, в которых принимал участие этот человек, в хронологическом порядке."
    timeline: [Event]
  }

  """
  Именованная группа людей — племя, нация, секта, армия или другой коллектив.
  Примеры: колено Левия, фарисеи, Двенадцать апостолов.
  """
  type PeopleGroup {
    "Уникальная запись ID"
    id: String!
    "Имя группы, например, \\"Племя Левия\\", \\"Фарисеи\\""
    groupName: String
    "Отдельные члены этой группы"
    members: [Person]
    "Стихи, в которых упоминается эта группа"
    verses: [Verse]
    "Временная метка последнего изменения"
    modified: String
    "Строка устаревших событий"
    events: String
    "События, связанные с этой группой"
    eventsDev: [Event]
    "Родительская группа(ы), частью которой является эта группа"
    partOf: [PeopleGroup]
  }

  """
  Географическое местоположение, упомянутое в Библии, с координатами, типом объекта
  и ссылками на людей и события, связанные с ним.
  """
  type Place {
    "Уникальная запись ID"
    id: String!
    "Внутренний ключ поиска, например, \\"jerusalem_1\\""
    placeLookup: String
    "Широта из набора данных OpenBible"
    openBibleLat: String
    "Долгота из набора данных OpenBible"
    openBibleLong: String
    "Название места, как оно отображается в KJV"
    kjvName: String
    "Название места, как оно появляется в ESV"
    esvName: String
    "Примечания или комментарии об этом месте"
    comment: String
    "Уровень точности координат"
    precision: String
    "Тип географического объекта: \\"Город\\", \\"Водный объект\\", \\"Гора\\", \\"Регион\\", \\"Страна\\" и т. д."
    featureType: String
    "Место, в котором эта запись является другим названием (Салем -> Иерусалим); null в канонических записях"
    canonicalPlace: Place
    "Основание связи: прямо, параллель, контекст, историческое, вариант или требует исправления"
    canonicalPlaceBasis: String
    "Ссылки OSIS, по которым проверено основание связи"
    canonicalPlaceRefs: String
    "В канонической записи, его другие названия (записи, каноническим местом которых является эта)"
    otherNames: [Place]
    "Места, которые это место находятся внутри: территория племени, город, римский регион, царство"
    partOf: [Place]
    "Места, которые находятся внутри этого"
    parts: [Place]
    "Места, которые находятся рядом или снаружи (Гефсимания -> Иерусалим)"
    near: [Place]
    "Места, находящиеся рядом с этим"
    nearby: [Place]
    "Первый год для мест, существовавших в определенный период, таких как царства (ISO 8601: -1094 = 1095 до н. э.)"
    startYear: Int
    "В прошлом году та же нумерация"
    endYear: Int
    "Вышел из эксплуатации 13 октября 2026 г.; всегда пусто"
    rootID: [String] @deprecated(reason: "Retired 2026-10-13. Use canonicalPlace for other names of a place.")
    "Альтернативные имена или псевдонимы"
    aliases: String
    "URL во внешнюю словарную статью"
    dictionaryLink: String
    "Текст внешней словарной статьи"
    dictionaryText: String
    "Количество стихов, в которых упоминается это место"
    verseCount: Int
    "Порядковый номер ID Номер"
    placeID: Int
    "Recogito URI аннотации"
    recogitoUri: String
    "Широта из набора данных Recogito"
    recogitoLat: String
    "Долгота из набора данных Recogito"
    recogitoLon: String
    "Люди, родившиеся в этом месте"
    peopleBorn: [Person]
    "Люди, умершие в этом месте"
    peopleDied: [Person]
    "Книги, написанные в этом месте"
    booksWritten: [Book]
    "Стихи, в которых упоминается это место"
    verses: [Verse]
    "Статус аннотации Recogito"
    recogitoStatus: String
    "Тип места Recogito"
    recogitoType: String
    "Комментарии аннотации Recogito"
    recogitoComments: String
    "Отображаемая метка Recogito"
    recogitoLabel: String
    "Уникальная Recogito ID"
    recogitoUID: String
    "Записаны люди или группы как был в этом месте"
    hasBeenHere: String
    "Предпочитаемая широта (десятичные градусы)"
    latitude: String
    "Предпочитаемая долгота (десятичные градусы)"
    longitude: String
    "Вышел на пенсию 13 октября 2026 г.; null"
    status: String @deprecated(reason: "Retired from the places table 2026-10-13.")
    "Отображаемый заголовок, может включать в себя значения неоднозначности"
    displayTitle: String
    "Буква алфавитной группировки"
    alphaGroup: String
    "Идентификатор для URL"
    slug: String
    "Выведен из эксплуатации 13 октября 2026 г.; всегда пусто"
    duplicateOf: [Place] @deprecated(reason: "Retired 2026-10-13. Use canonicalPlace.")
    "Оспаривается ли идентификация этого места"
    ambiguous: Boolean
    "Записи библейского словаря Истона, связанные с этим местом"
    eastons: [Easton]
    "Фрагменты словарного текста"
    dictText: [String]
    "Временная метка последнего изменения"
    modified: String
    "События, которые произошли здесь"
    eventsHere: [Event]
    "Более конкретный подтип функции"
    featureSubType: String
  }

  """
  Библейское событие — повествовательное событие с названием, временными рамками, участниками
  , местами и связанными стихами.

  sortKey — это число с плавающей запятой, представляющее приблизительный год (отрицательное значение = до нашей эры),
  полезно для хронологического упорядочения и фильтрации диапазона.
  """
  type Event {
    "Уникальная запись ID"
    id: String!
    "Название события, например, \\"Сотворение всего\\", \\"Крещение Иисуса\\""
    title: String
    "Дата начала (хронология Джонса): ISO 8601 астрономический год (\\"-4003\\" = 4004 г. до н.э.) или дата ГГГГ-ММ-ДД (\\"0030-04-04\\")"
    startDate: String
    "Строка продолжительности, например, \\"7D\\" (7 дней), \\"40Y\\" (40 лет)"
    duration: String
    "Люди, принимавшие участие в этом событии"
    participants: [Person]
    "Места, где произошло это событие"
    locations: [Place]
    "Стихи, описывающие или относящиеся к этому событию"
    verses: [Verse]
    "Событие, которое непосредственно предшествует этому событию в повествовании"
    predecessor: [Event]
    "Значение временного лага между предшественником и этим событием"
    lag: String
    "Родительское событие(я), это событие является частью"
    partOf: [Event]
    "Дополнительные примечания об этом событии"
    notes: String
    "Сортировка строки на основе ссылки на стих"
    verseSort: String
    "Группы людей, участвующие в этом событии"
    groups: [PeopleGroup]
    "Временная метка последнего изменения"
    modified: String
    "Числовой ключ сортировки, представляющий приблизительный год (отрицательный = до нашей эры)"
    sortKey: Float
    "Охватывает ли это событие диапазон времени, а не одну точку"
    rangeFlag: Boolean
    "Тип временной задержки по сравнению с предшественником: \\"YR\\", \\"DAY\\" и т. д."
    lagType: String
    "Последовательное событие ID Номер"
    eventID: Int
  }

  """
  Запись из Библейского словаря Истона, опционально связанная с
  человеком или местом в наборе данных.
  """
  type Easton {
    "Уникальная запись ID"
    id: String!
    "Ключ поиска в словаре"
    dictLookup: String
    "Идентификатор термина в словаре"
    termID: String
    "Термин словаря (заголовок), например, \\"Аарон\\", \\"Крещение\\""
    termLabel: String
    "Параграф определения ID"
    defId: String
    "Включает ли запись список"
    hasList: String
    "Номер позиции в записи, состоящей из нескольких частей"
    itemNum: Int
    "Как эта запись сопоставлялась с записями набора данных: \\"person\\", \\"place\\" или \\"unmatched\\""
    matchType: String
    "Слаги совпадающих записей"
    matchSlugs: String
    "Полный текст определения"
    dictText: String
    "Записи о людях, связанные с этой словарной статьей"
    personLookup: [Person]
    "Записи о местах, связанные с этой словарной статьей"
    placeLookup: [Place]
    "Индексная позиция в словаре"
    index: Int
  }

  # ── Запросы ───────────────────────────────────────────────────────────

  type Query {
    """
    Возврат книг Библии, опционально отфильтрованных и с постраничной разбивкой.

    Примеры:
    \`\`\`graphql
    # Все книги Нового Завета
    books(where: { testament: { eq: "Новый Завет" } }) { bookName chapterCount }

    # Книги с именем "Самуил"
    books(where: { bookName: { contains: "самуил" } }) { bookName }

    # Страница 2 книг Старого Завета (10 на странице)
    books(where: { testament: { eq: "Старый Завет" } }, limit: 10, offset: 10) { bookName }
    \`\`\`
    """
    books(
      "Фильтровать книги по одному или нескольким полям (логика AND)"
      where: BookFilter
      "Максимальное количество возвращаемых результатов"
      limit: Int
      "Количество результатов, которые нужно пропустить (для нумерации страниц)"
      offset: Int
    ): [Book]

    """
    Возвращает главы, опционально отфильтрованные и разбитые на страницы.

    Примеры:
    \`\`\`graphql
    # Все 50 глав книги Генезис
    chapters(where: { osisRef: { contains: "Gen" } }) { osisRef chapterNum }

    # Глава 1 каждой книги
    chapters(where: { chapterNum: { eq: 1 } }) { osisRef book { bookName } }
    \`\`\`
    """
    chapters(
      "Фильтрация глав по одному или нескольким полям (логика AND)"
      where: ChapterFilter
      "Максимальное количество возвращаемых результатов"
      limit: Int
      "Количество результатов, которые нужно пропустить (для нумерации страниц)"
      offset: Int
    ): [Chapter]

    """
    Возврат стихов, опционально отфильтрованных и разбитых на страницы.

    Примеры:
    \`\`\`graphql
    # Метаданные стиха по ссылке OSIS
    verses(where: { osisRef: { eq: "John.3.16" } }) { osisRef people { name } places { kjvName } }

    # Стихи периода служения Нового Завета
    verses(where: { yearNum: { gte: 30, lte: 33 } }, limit: 50) { osisRef yearNum }

    # Текстовые поля в публичных данных пусты; текст БКИ хранится отдельно.
    \`\`\`
    """
    verses(
      "Фильтрация стихов по одному или нескольким полям (логика AND)"
      where: VerseFilter
      "Максимальное количество возвращаемых результатов"
      limit: Int
      "Количество результатов, которые нужно пропустить (для нумерации страниц)"
      offset: Int
    ): [Verse]

    """
    Вернуть людей, опционально фильтруется и разбивается на страницы.

    Примеры:
    \`\`\`graphql
    # Все женщины в наборе данных
    people(where: { gender: { eq: "Женский" } }) { name verseCount }

    # Основные фигуры (входят в более чем 200 стихов)
    people(where: { verseCount: { gte: 200 } }) { name verseCount }

    # Поиск по ярлыку
    people(where: { slug: { eq: "moses_2108" } }) { name father { name } }
    \`\`\`
    """
    people(
      "Фильтрация людей по одному или нескольким полям (AND) логика)"
      where: PersonFilter
      "Максимальное количество возвращаемых результатов"
      limit: Int
      "Число пропущенных результатов (для разбиения на страницы)"
      offset: Int
    ): [Person]

    """
    Возвращаемые места, дополнительно отфильтрованные и разбитые на страницы.

    Примеры:
    \`\`\`graphql
    # Реки и моря
    places(where: { featureType: { eq: "Водный объект" } }) { kjvName latitude longitude }

    # Места с «Иорданом» в названии
    places(where: { kjvName: { contains: "иордан" } }) { kjvName verseCount }

    # Основные места (более 400 упоминаний в стихах)
    places(where: { verseCount: { gte: 400 } }) { kjvName verseCount }
    \`\`\`
    """
    places(
      "Фильтровать места по одному или нескольким полям (логика AND)"
      where: PlaceFilter
      "Максимальное количество возвращаемых результатов"
      limit: Int
      "Количество результатов, которые нужно пропустить (для нумерации страниц)"
      offset: Int
    ): [Place]

    """
    Возвращать события, опционально фильтруемые и разбиты на страницы.

    События сортируются в соответствии с их естественным порядком в наборе данных. Используйте sortKey для хронологического порядка
    (отрицательные значения = BC).

    Примеры:
    \`\`\`graphql
    # События с «исходом» в заголовке
    events(where: { title: { contains: "исход" } }) {
      title startDate participants { name }
    }

    # Конкретное событие ID
    events(where: { eventID: { eq: 1 } }) { title startDate }

    # События в хронологическом диапазоне (1000–900 гг. до н.э.)
    events(where: { sortKey: { gte: -1000, lte: -900 } }) {
      title sortKey locations { kjvName }
    }

    # Первые 20 событий
    events(limit: 20) { title startDate sortKey }
    \`\`\`
    """
    events(
      "Фильтровать события по одному или нескольким полям (логика AND)"
      where: EventFilter
      "Максимальное количество возвращаемых результатов"
      limit: Int
      "Количество результатов, которые нужно пропустить (для нумерации страниц)"
      offset: Int
    ): [Event]

    """
    Возвращать группы людей (племена, нации, секты и т. д.), опционально отфильтрованные.

    Примеры:
    \`\`\`graphql
    # Все племена
    peopleGroups(where: { groupName: { contains: "колено" } }) { groupName members { name } }

    # Точная группа
    peopleGroups(where: { groupName: { eq: "Апостолы" } }) {
      groupName members { name }
    }
    \`\`\`
    """
    peopleGroups(
      "Фильтровать группы по одному или нескольким полям (логика AND)"
      where: PeopleGroupFilter
      "Максимальное количество возвращаемых результатов"
      limit: Int
      "Количество результатов для пропуска (для разбиения на страницы)"
      offset: Int
    ): [PeopleGroup]

    """
    Возвращает записи из Библейского словаря Истона, с возможностью фильтрации.

    Примеры:
    \`\`\`graphql
    # Найдите конкретный термин
    easton(where: { termLabel: { eq: "Аарон" } }) { termLabel dictText }

    # Все записи, соответствующие человеку
    easton(where: { matchType: { eq: "person" } }, limit: 20) { termLabel personLookup { name } }
    \`\`\`
    """
    easton(
      "Фильтровать записи словаря по одному или нескольким полям (логика AND)"
      where: EastonFilter
      "Максимальное количество возвращаемых результатов"
      limit: Int
      "Количество результатов, которые нужно пропустить (для нумерации страниц)"
      offset: Int
    ): [Easton]

    """
    Поиск по ссылке OSIS или тексту, если он предоставлен отдельно.
    В публичной базе текстовые поля намеренно пусты.

    Пример: searchVerses(input: "John.3.16")
    """
    searchVerses(
      "Текст для поиска в osisRef или verseText (регистронезависимо)"
      input: String!
    ): [Verse]

    """
    Полнотекстовый поиск людей по имени, альтернативному имени или ключу поиска.
    Возвращает всех людей, для которых входная строка соответствует любому из этих полей.

    Пример: searchPeople(input: "Моисей") или searchPeople(input: "Израиль")
    """
    searchPeople(
      "Текст для поиска по имени, также вызываемому или personLookup (без учета регистра)"
      input: String!
    ): [Person]

    """
    Поиск мест по имени БКИ, отображаемому заголовку, ключу поиска или альтернативному названию.
    Возвращает все места, где входная строка соответствует любому из этих полей.

    Пример: searchPlaces(input: "Иерусалим") или searchPlaces(input: "египет")
    """
    searchPlaces(
      "Текст для поиска в kjvName, displayTitle, placeLookup или aliases (без учета регистра)"
      input: String!
    ): [Place]
  }
`;

// ─ ─ Загрузка данных ─────────────────────────────────────────────────────────────

// Разрешите каталог json/. Попробуйте пути-кандидаты по порядку:
//   1. Repo root relative to this file (local dev): api/netlify/functions/ -> ../../../json
//   2. Bundled alongside function at Lambda root (Netlify deploy): ../../../json same as above
//      , но NFT размещает включенные_файлы относительно корня репозитория, поэтому попробуйте также ../../json и ./json
const candidateDirs = [
  path.join(__dirname, '../../../json'), // local dev: api/netlify/functions -> repo root/json
  path.join(__dirname, '../../json'),    // one level shallower (nft bundle layout)
  path.join(__dirname, 'json'),          // same directory as function
  path.join(process.cwd(), 'json'),      // cwd-relative (Lambda /var/task/json)
];

const dataDir = candidateDirs.find(dir => fs.existsSync(path.join(dir, 'books.json'))) || candidateDirs[0];
console.log('[graphql] dataDir resolved to:', dataDir);

const data = {};
const maps = {};

const types = ['books', 'chapters', 'verses', 'people', 'places', 'events', 'peopleGroups', 'easton'];

types.forEach(type => {
  const filePath = path.join(dataDir, `${type}.json`);
  if (fs.existsSync(filePath)) {
    data[type] = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    maps[type] = new Map(data[type].map(item => [item.id, item]));
  } else {
    console.warn('[graphql] WARNING: could not find', filePath);
    data[type] = [];
    maps[type] = new Map();
  }
});

// Вторичные карты поиска для полей, которые используют альтернативные ключи вместо записи IDs
const peopleByLookup = new Map(data.people.map(p => [p.fields.personLookup, p]));

// ── Помощники фильтра ─────────────────────────────────────────────────────────

/**
 * Проверьте один StringFilter на соответствие значению.
 * { eq } — case-sensitive exact match
 * { contains } — case-insensitive substring match
 * Возвращает true, если фильтр удовлетворен (или если фильтр null/undefined).
 */
function matchString(filter, value) {
  if (!filter) return true;
  const str = value == null ? '' : String(value);
  if (filter.eq !== undefined && filter.eq !== null) {
    if (str !== filter.eq) return false;
  }
  if (filter.contains !== undefined && filter.contains !== null) {
    if (!str.toLowerCase().includes(filter.contains.toLowerCase())) return false;
  }
  return true;
}

/**
 * Проверьте один IntFilter на соответствие значению.
 * { eq } — exact match; { gte } — >=; { lte } — <=
 */
function matchInt(filter, value) {
  if (!filter) return true;
  const num = value == null ? null : Number(value);
  if (filter.eq !== undefined && filter.eq !== null) {
    if (num !== filter.eq) return false;
  }
  if (filter.gte !== undefined && filter.gte !== null) {
    if (num == null || num < filter.gte) return false;
  }
  if (filter.lte !== undefined && filter.lte !== null) {
    if (num == null || num > filter.lte) return false;
  }
  return true;
}

/**
 * Проверьте BooleanFilter на соответствие значению.
 */
function matchBool(filter, value) {
  if (!filter) return true;
  if (filter.eq !== undefined && filter.eq !== null) {
    if (Boolean(value) !== filter.eq) return false;
  }
  return true;
}

/**
 * Примените предложениеwhere + необязательный предел/смещение к массиву необработанных записей.
 * fieldMap — это объект с ключом по имени поля фильтра, каждое значение — это функция.
 * (record) => rawValue для извлечения поля из исходной записи JSON.
 */
function applyFilter(records, where, limit, offset, fieldMap) {
  let results = records;

  if (where) {
    results = records.filter(record => {
      for (const [key, extract] of Object.entries(fieldMap)) {
        const filterValue = where[key];
        if (!filterValue) continue;
        const rawValue = extract(record);
        // Определение типа фильтра по полям, присутствующим в объекте фильтра.
        if ('eq' in filterValue || 'contains' in filterValue) {
          if (!matchString(filterValue, rawValue)) return false;
        } else if ('gte' in filterValue || 'lte' in filterValue) {
          if (!matchInt(filterValue, rawValue)) return false;
        } else if ('eq' in filterValue && typeof filterValue.eq === 'boolean') {
          if (!matchBool(filterValue, rawValue)) return false;
        }
      }
      return true;
    });
  }

  if (offset) results = results.slice(offset);
  if (limit)  results = results.slice(0, limit);

  return results;
}

/**
 * Общий диспетчер фильтров: проверяет ключи объекта фильтра и применяет
 * правильное сопоставление на основе типа фильтра (String/Int/Boolean).
 *
 * Определяем тип фильтра по присутствующим ключам:
 *   StringFilter имеет { eq?, contains? }, где eq — это строка
 *   IntFilter имеет { eq?, gte?, lte? }, где eq — число
 *   BooleanFilter имеет { eq }, где eq — логическое значение
 */
function testFilter(filterValue, rawValue) {
  if (!filterValue || typeof filterValue !== 'object') return true;
  const keys = Object.keys(filterValue).filter(k => filterValue[k] !== null && filterValue[k] !== undefined);
  if (keys.length === 0) return true;

  // Логический фильтр: eq явно является логическим.
  if ('eq' in filterValue && typeof filterValue.eq === 'boolean' && !('contains' in filterValue)) {
    return matchBool(filterValue, rawValue);
  }
  // Int-фильтр: имеет gte или lte, или eq — это число.
  if ('gte' in filterValue || 'lte' in filterValue || ('eq' in filterValue && typeof filterValue.eq === 'number')) {
    return matchInt(filterValue, rawValue);
  }
  // По умолчанию: строковый фильтр
  return matchString(filterValue, rawValue);
}

/**
 * Создайте функцию фильтра для заданного предложенияwhere и карты извлечения полей.
 * Возвращает предикат (record) => boolean.
 */
function buildPredicate(where, fieldMap) {
  if (!where) return () => true;
  return (record) => {
    for (const [key, extract] of Object.entries(fieldMap)) {
      const filterValue = where[key];
      if (!filterValue) continue;
      const rawValue = extract(record);
      if (!testFilter(filterValue, rawValue)) return false;
    }
    return true;
  };
}

/**
 * Отфильтруйте, а затем разбейте набор данных на страницы.
 */
function query(records, where, limit, offset, fieldMap) {
  const predicate = buildPredicate(where, fieldMap);
  let results = where ? records.filter(predicate) : records;
  if (offset) results = results.slice(offset);
  if (limit)  results = results.slice(0, limit);
  return results;
}

// ── Карты экстрактора полей (по одной на тип) ──────────────────────────────────────

const bookFields = {
  id:           r => r.id,
  bookName:     r => r.fields.bookName,
  osisName:     r => r.fields.osisName,
  shortName:    r => r.fields.shortName,
  testament:    r => r.fields.testament,
  bookDiv:      r => r.fields.bookDiv,
  bookOrder:    r => r.fields.bookOrder,
  chapterCount: r => r.fields.chapterCount,
  verseCount:   r => r.fields.verseCount,
  slug:         r => r.fields.slug,
  linkedPeopleCount: r => r.fields.linkedPeopleCount,
  linkedPlacesCount: r => r.fields.linkedPlacesCount,
};

const chapterFields = {
  id:           r => r.id,
  osisRef:      r => r.fields.osisRef,
  slug:         r => r.fields.slug,
  chapterNum:   r => r.fields.chapterNum,
  peopleCount:  r => r.fields.peopleCount,
  placesCount:  r => r.fields.placesCount,
  writerCount:  r => r.fields['writer count'],
  linkedPeopleCount: r => r.fields.linkedPeopleCount,
  linkedPlacesCount: r => r.fields.linkedPlacesCount,
};

const verseFields = {
  id:          r => r.id,
  osisRef:     r => r.fields.osisRef,
  verseText:   r => r.fields.verseText,
  yearNum:     r => r.fields.yearNum,
  peopleCount: r => r.fields.peopleCount,
  status:      r => r.fields.status,
};

const personFields = {
  id:            r => r.id,
  name:          r => r.fields.name,
  displayTitle:  r => r.fields.displayTitle,
  personLookup:  r => r.fields.personLookup,
  gender:        r => r.fields.gender,
  slug:          r => r.fields.slug,
  alsoCalled:    r => r.fields.alsoCalled,
  alphaGroup:    r => r.fields.alphaGroup,
  status:        r => r.fields.status,
  ambiguous:     r => r.fields.ambiguous,
  isProperName:  r => r.fields.isProperName,
  verseCount:    r => r.fields.verseCount ?? r.fields.verses?.length ?? 0,
  minYear:       r => r.fields.minYear,
  maxYear:       r => r.fields.maxYear,
};

const placeFields = {
  id:             r => r.id,
  kjvName:        r => r.fields.kjvName,
  esvName:        r => r.fields.esvName,
  displayTitle:   r => r.fields.displayTitle,
  placeLookup:    r => r.fields.placeLookup,
  featureType:    r => r.fields.featureType,
  featureSubType: r => r.fields.featureSubType,
  slug:           r => r.fields.slug,
  alphaGroup:     r => r.fields.alphaGroup,
  status:         r => r.fields.status,
  ambiguous:      r => r.fields.ambiguous,
  verseCount:     r => r.fields.verseCount ?? r.fields.verses?.length ?? 0,
};

const eventFields = {
  id:        r => r.id,
  title:     r => r.fields.title,
  notes:     r => r.fields.notes,
  startDate: r => r.fields.startDate,
  duration:  r => r.fields.duration,
  lagType:   r => r.fields.lagType,
  rangeFlag: r => r.fields.rangeFlag,
  eventID:   r => r.fields.eventID,
  sortKey:   r => r.fields.sortKey,
};

const peopleGroupFields = {
  id:        r => r.id,
  groupName: r => r.fields.groupName,
};

const eastonFields = {
  id:         r => r.id,
  termLabel:  r => r.fields.termLabel,
  dictLookup: r => r.fields.dictLookup,
  matchType:  r => r.fields.matchType,
  dictText:   r => r.fields.dictText,
};

// ── Резолверы ──────────────────────────────────────────────────────────────

const resolvers = {
  Query: {
    books:        (_, { where, limit, offset } = {}) => query(data.books,        where, limit, offset, bookFields),
    chapters:     (_, { where, limit, offset } = {}) => query(data.chapters,     where, limit, offset, chapterFields),
    verses:       (_, { where, limit, offset } = {}) => query(data.verses,       where, limit, offset, verseFields),
    people:       (_, { where, limit, offset } = {}) => query(data.people,       where, limit, offset, personFields),
    places:       (_, { where, limit, offset } = {}) => query(data.places,       where, limit, offset, placeFields),
    events:       (_, { where, limit, offset } = {}) => query(data.events,       where, limit, offset, eventFields),
    peopleGroups: (_, { where, limit, offset } = {}) => query(data.peopleGroups, where, limit, offset, peopleGroupFields),
    easton:       (_, { where, limit, offset } = {}) => query(data.easton,       where, limit, offset, eastonFields),

    searchVerses: (_, { input }) => {
      const lowerInput = input.toLowerCase();
      return data.verses.filter(v =>
        v.fields.osisRef?.toLowerCase().includes(lowerInput) ||
        v.fields.verseText?.toLowerCase().includes(lowerInput)
      );
    },
    searchPeople: (_, { input }) => {
      const lowerInput = input.toLowerCase();
      return data.people.filter(p =>
        p.fields.name?.toLowerCase().includes(lowerInput) ||
        p.fields.alsoCalled?.toLowerCase().includes(lowerInput) ||
        p.fields.personLookup?.toLowerCase().includes(lowerInput)
      );
    },
    searchPlaces: (_, { input }) => {
      const lowerInput = input.toLowerCase();
      return data.places.filter(p =>
        p.fields.kjvName?.toLowerCase().includes(lowerInput) ||
        p.fields.displayTitle?.toLowerCase().includes(lowerInput) ||
        p.fields.placeLookup?.toLowerCase().includes(lowerInput) ||
        p.fields.aliases?.toLowerCase().includes(lowerInput)
      );
    },
  },

  Book: {
    osisName:    (book) => book.fields.osisName,
    bookName:    (book) => book.fields.bookName,
    chapterCount:(book) => book.fields.chapterCount,
    bookDiv:     (book) => book.fields.bookDiv,
    shortName:   (book) => book.fields.shortName,
    bookOrder:   (book) => book.fields.bookOrder,
    verses:      (book) => book.fields.verses?.map(id => maps.verses.get(id)).filter(Boolean) || [],
    yearWritten: (book) => book.fields.yearWritten || [],
    placeWritten:(book) => book.fields.placeWritten?.map(id => maps.places.get(id)).filter(Boolean) || [],
    verseCount:  (book) => book.fields.verseCount,
    chapters:    (book) => book.fields.chapters?.map(id => maps.chapters.get(id)).filter(Boolean) || [],
    writers:     (book) => book.fields.writers?.map(id => maps.people.get(id) || peopleByLookup.get(id)).filter(Boolean) || [],
    testament:   (book) => book.fields.testament,
    slug:        (book) => book.fields.slug,
    peopleCount: (book) => book.fields.peopleCount,
    placeCount:  (book) => book.fields.placeCount,
    linkedPeopleCount: (book) => book.fields.linkedPeopleCount,
    linkedPlacesCount: (book) => book.fields.linkedPlacesCount,
  },

  Chapter: {
    osisRef:     (chapter) => chapter.fields.osisRef,
    book:        (chapter) => chapter.fields.book?.map(id => maps.books.get(id)).filter(Boolean) || [],
    chapterNum:  (chapter) => chapter.fields.chapterNum,
    writer:      (chapter) => chapter.fields.writer?.map(id => maps.people.get(id)).filter(Boolean) || [],
    verses:      (chapter) => chapter.fields.verses?.map(id => maps.verses.get(id)).filter(Boolean) || [],
    slug:        (chapter) => chapter.fields.slug,
    peopleCount: (chapter) => chapter.fields.peopleCount,
    placesCount: (chapter) => chapter.fields.placesCount,
    modified:    (chapter) => chapter.fields.modified,
    writerCount: (chapter) => chapter.fields['writer count'],
    linkedPeopleCount: (chapter) => chapter.fields.linkedPeopleCount,
    linkedPlacesCount: (chapter) => chapter.fields.linkedPlacesCount,
  },

  Verse: {
    osisRef:     (verse) => verse.fields.osisRef,
    verseNum:    (verse) => verse.fields.verseNum,
    verseText:   (verse) => verse.fields.verseText,
    book:        (verse) => verse.fields.book?.map(id => maps.books.get(id)).filter(Boolean) || [],
    people:      (verse) => verse.fields.people?.map(id => maps.people.get(id)).filter(Boolean) || [],
    peopleCount: (verse) => verse.fields.peopleCount,
    places:      (verse) => verse.fields.places?.map(id => maps.places.get(id)).filter(Boolean) || [],
    placesCount: (verse) => verse.fields.placesCount,
    yearNum:     (verse) => verse.fields.yearNum,
    peopleGroups:(verse) => verse.fields.peopleGroups?.map(id => maps.peopleGroups.get(id)).filter(Boolean) || [],
    chapter:     (verse) => verse.fields.chapter?.map(id => maps.chapters.get(id)).filter(Boolean) || [],
    status:      (verse) => verse.fields.status,
    mdText:      (verse) => verse.fields.mdText,
    richText:    (verse) => verse.fields.richText,
    verseID:     (verse) => verse.fields.verseID,
    modified:    (verse) => verse.fields.modified,
    event:       (verse) => verse.fields.event?.map(id => maps.events.get(id)).filter(Boolean) || [],
  },

  Person: {
    personLookup:          (person) => person.fields.personLookup,
    personID:              (person) => person.fields.personID,
    name:                  (person) => person.fields.name,
    surname:               (person) => person.fields.surname,
    isProperName:          (person) => person.fields.isProperName,
    gender:                (person) => person.fields.gender,
    birthYear:             (person) => person.fields.birthYear != null ? parseInt(person.fields.birthYear, 10) : null,
    deathYear:             (person) => person.fields.deathYear != null ? parseInt(person.fields.deathYear, 10) : null,
    memberOf:              (person) => person.fields.memberOf?.map(id => maps.peopleGroups.get(id)).filter(Boolean) || [],
    birthPlace:            (person) => person.fields.birthPlace?.map(id => maps.places.get(id)).filter(Boolean) || [],
    deathPlace:            (person) => person.fields.deathPlace?.map(id => maps.places.get(id)).filter(Boolean) || [],
    dictionaryLink:        (person) => person.fields.dictionaryLink,
    dictionaryText:        (person) => person.fields.dictionaryText,
    events:                (person) => person.fields.events,
    verseCount:            (person) => person.fields.verseCount ?? person.fields.verses?.length ?? 0,
    verses:                (person) => person.fields.verses?.map(id => maps.verses.get(id)).filter(Boolean) || [],
    siblings:              (person) => person.fields.siblings?.map(id => maps.people.get(id)).filter(Boolean) || [],
    halfSiblingsSameMother:(person) => person.fields.halfSiblingsSameMother?.map(id => maps.people.get(id)).filter(Boolean) || [],
    halfSiblingsSameFather:(person) => person.fields.halfSiblingsSameFather?.map(id => maps.people.get(id)).filter(Boolean) || [],
    chaptersWritten:       (person) => person.fields.chaptersWritten?.map(id => maps.chapters.get(id)).filter(Boolean) || [],
    mother:                (person) => person.fields.mother?.map(id => maps.people.get(id)).filter(Boolean) || [],
    father:                (person) => person.fields.father?.map(id => maps.people.get(id)).filter(Boolean) || [],
    fatherRelationType:    (person) => person.fields.fatherRelationType ?? null,
    fatherRelationRefs:    (person) => person.fields.fatherRelationRefs ?? null,
    children:              (person) => person.fields.children?.map(id => maps.people.get(id)).filter(Boolean) || [],
    minYear:               (person) => person.fields.minYear,
    maxYear:               (person) => person.fields.maxYear,
    displayTitle:          (person) => person.fields.displayTitle,
    status:                (person) => person.fields.status,
    alphaGroup:            (person) => person.fields.alphaGroup,
    slug:                  (person) => person.fields.slug,
    partners:              (person) => person.fields.partners?.map(id => maps.people.get(id)).filter(Boolean) || [],
    alsoCalled:            (person) => person.fields.alsoCalled,
    ambiguous:             (person) => person.fields.ambiguous,
    eastons:               (person) => person.fields.eastons?.map(id => maps.easton.get(id)).filter(Boolean) || [],
    dictText:              (person) => Array.isArray(person.fields.dictText) ? person.fields.dictText : person.fields.dictText ? [person.fields.dictText] : [],
    modified:              (person) => person.fields.modified,
    timeline:              (person) => person.fields.timeline?.map(id => maps.events.get(id)).filter(Boolean) || [],
  },

  PeopleGroup: {
    groupName: (group) => group.fields.groupName,
    members:   (group) => group.fields.members?.map(id => maps.people.get(id)).filter(Boolean) || [],
    verses:    (group) => group.fields.verses?.map(id => maps.verses.get(id)).filter(Boolean) || [],
    modified:  (group) => group.fields.modified,
    events:    (group) => group.fields.events,
    eventsDev: (group) => group.fields.events_dev?.map(id => maps.events.get(id)).filter(Boolean) || [],
    partOf:    (group) => group.fields.partOf?.map(id => maps.peopleGroups.get(id)).filter(Boolean) || [],
  },

  Place: {
    placeLookup:     (place) => place.fields.placeLookup,
    openBibleLat:    (place) => place.fields.openBibleLat,
    openBibleLong:   (place) => place.fields.openBibleLong,
    kjvName:         (place) => place.fields.kjvName,
    esvName:         (place) => place.fields.esvName,
    comment:         (place) => place.fields.comment,
    precision:       (place) => place.fields.precision,
    featureType:     (place) => place.fields.featureType,
    canonicalPlace:  (place) => maps.places.get(place.fields.canonicalPlace?.[0]) || null,
    canonicalPlaceBasis: (place) => place.fields.canonicalPlaceBasis ?? null,
    canonicalPlaceRefs: (place) => place.fields.canonicalPlaceRefs ?? null,
    otherNames:      (place) => place.fields.otherNames?.map(id => maps.places.get(id)).filter(Boolean) || [],
    partOf:          (place) => place.fields.partOf?.map(id => maps.places.get(id)).filter(Boolean) || [],
    parts:           (place) => place.fields.parts?.map(id => maps.places.get(id)).filter(Boolean) || [],
    near:            (place) => place.fields.near?.map(id => maps.places.get(id)).filter(Boolean) || [],
    nearby:          (place) => place.fields.nearby?.map(id => maps.places.get(id)).filter(Boolean) || [],
    startYear:       (place) => place.fields.startYear ?? null,
    endYear:         (place) => place.fields.endYear ?? null,
    rootID:          (place) => place.fields.rootID || [],
    aliases:         (place) => place.fields.aliases,
    dictionaryLink:  (place) => place.fields.dictionaryLink,
    dictionaryText:  (place) => place.fields.dictionaryText,
    verseCount:      (place) => place.fields.verseCount ?? place.fields.verses?.length ?? 0,
    placeID:         (place) => place.fields.placeID,
    recogitoUri:     (place) => place.fields.recogitoUri,
    recogitoLat:     (place) => place.fields.recogitoLat,
    recogitoLon:     (place) => place.fields.recogitoLon,
    peopleBorn:      (place) => place.fields.peopleBorn?.map(id => maps.people.get(id)).filter(Boolean) || [],
    peopleDied:      (place) => place.fields.peopleDied?.map(id => maps.people.get(id)).filter(Boolean) || [],
    booksWritten:    (place) => place.fields.booksWritten?.map(id => maps.books.get(id)).filter(Boolean) || [],
    verses:          (place) => place.fields.verses?.map(id => maps.verses.get(id)).filter(Boolean) || [],
    recogitoStatus:  (place) => place.fields.recogitoStatus,
    recogitoType:    (place) => place.fields.recogitoType,
    recogitoComments:(place) => place.fields.recogitoComments,
    recogitoLabel:   (place) => place.fields.recogitoLabel,
    recogitoUID:     (place) => place.fields.recogitoUID,
    hasBeenHere:     (place) => place.fields.hasBeenHere,
    latitude:        (place) => place.fields.latitude,
    longitude:       (place) => place.fields.longitude,
    status:          (place) => place.fields.status,
    displayTitle:    (place) => place.fields.displayTitle,
    alphaGroup:      (place) => place.fields.alphaGroup,
    slug:            (place) => place.fields.slug,
    duplicateOf:     (place) => place.fields.duplicateOf?.map(id => maps.places.get(id)).filter(Boolean) || [],
    ambiguous:       (place) => place.fields.ambiguous,
    eastons:         (place) => place.fields.eastons?.map(id => maps.easton.get(id)).filter(Boolean) || [],
    dictText:        (place) => Array.isArray(place.fields.dictText) ? place.fields.dictText : place.fields.dictText ? [place.fields.dictText] : [],
    modified:        (place) => place.fields.modified,
    eventsHere:      (place) => place.fields.eventsHere?.map(id => maps.events.get(id)).filter(Boolean) || [],
    featureSubType:  (place) => place.fields.featureSubType,
  },

  Event: {
    title:        (event) => event.fields.title,
    startDate:    (event) => event.fields.startDate,
    duration:     (event) => event.fields.duration,
    participants: (event) => event.fields.participants?.map(id => maps.people.get(id)).filter(Boolean) || [],
    locations:    (event) => event.fields.locations?.map(id => maps.places.get(id)).filter(Boolean) || [],
    verses:       (event) => event.fields.verses?.map(id => maps.verses.get(id)).filter(Boolean) || [],
    predecessor:  (event) => event.fields.predecessor?.map(id => maps.events.get(id)).filter(Boolean) || [],
    lag:          (event) => event.fields.lag,
    partOf:       (event) => event.fields.partOf?.map(id => maps.events.get(id)).filter(Boolean) || [],
    notes:        (event) => event.fields.notes,
    verseSort:    (event) => event.fields.verseSort,
    groups:       (event) => event.fields.groups?.map(id => maps.peopleGroups.get(id)).filter(Boolean) || [],
    modified:     (event) => event.fields.modified,
    sortKey:      (event) => event.fields.sortKey,
    rangeFlag:    (event) => event.fields.rangeFlag,
    lagType:      (event) => event.fields.lagType,
    eventID:      (event) => event.fields.eventID,
  },

  Easton: {
    dictLookup:   (easton) => easton.fields.dictLookup,
    termID:       (easton) => easton.fields.termID,
    termLabel:    (easton) => easton.fields.termLabel,
    defId:        (easton) => easton.fields.def_id,
    hasList:      (easton) => easton.fields.has_list,
    itemNum:      (easton) => easton.fields.itemNum,
    matchType:    (easton) => easton.fields.matchType,
    matchSlugs:   (easton) => easton.fields.matchSlugs,
    dictText:     (easton) => easton.fields.dictText,
    personLookup: (easton) => easton.fields.personLookup?.map(id => maps.people.get(id)).filter(Boolean) || [],
    placeLookup:  (easton) => easton.fields.placeLookup?.map(id => maps.places.get(id)).filter(Boolean) || [],
    index:        (easton) => easton.fields.index,
  },
};

// ── Сервер Apollo ──────────────────────────────────────────────────────────

let apolloServer;

const getApolloServer = async () => {
  if (!apolloServer) {
    apolloServer = new ApolloServer({
      typeDefs,
      resolvers,
      plugins: [ApolloServerPluginLandingPageLocalDefault()],
    });
    await apolloServer.start();
  }
  return apolloServer;
};

exports.handler = async (event, context) => {
  try {
    const server = await getApolloServer();

    // Декодирование тела: Netlify может закодировать его в формате Base64; Аполлону 4 нужен разобранный объект
    let body = event.body;
    if (event.isBase64Encoded && body) {
      body = Buffer.from(body, 'base64').toString('utf8');
    }
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (_) { /* leave as string, Apollo will error */ }
    }

    const response = await server.executeHTTPGraphQLRequest({
      httpGraphQLRequest: {
        method: event.httpMethod,
        headers: {
          get: (name) => event.headers[name.toLowerCase()] || event.headers[name],
        },
        body,
        search: event.queryStringParameters ? new URLSearchParams(event.queryStringParameters) : undefined,
      },
      context: async () => ({}),
    });
    return {
      statusCode: response.status || 200,
      headers: Object.fromEntries(response.headers.entries()),
      body: response.body.kind === 'complete' ? response.body.string : JSON.stringify(response.body),
    };
  } catch (err) {
    console.error('[graphql] handler error:', err);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ errors: [{ message: err.message }] }),
    };
  }
};
