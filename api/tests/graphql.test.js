/**
 * Автоматизированные интеграционные тесты для метаданных Библии Theographic GraphQL API.
 *
 * По умолчанию тестируется обработчик GraphQL с локальными данными без запуска отдельного сервера.
 * Для проверки работающего HTTP API задайте его адрес переменной API_URL.
 * Использует встроенный инструмент запуска тестов Node (node:test) — дополнительные зависимости не требуются.
 *
 * Использование:
 *   node --test tests/graphql.test.js
 *   node --test --test-reporter=spec tests/graphql.test.js
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const API_URL = process.env.API_URL || 'http://localhost:8888/api/graphql';

// ---------------------------------------------------------------------------
// Вспомогательная функция
// ---------------------------------------------------------------------------

async function gql(query) {
  let json;
  if (process.env.API_URL) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${API_URL}`);
    json = await res.json();
  } else {
    const { handler } = require('../netlify/functions/graphql');
    const res = await handler({
      httpMethod: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    json = JSON.parse(res.body);
    if (res.statusCode !== 200) throw new Error(`HTTP ${res.statusCode}: ${res.body}`);
  }
  if (json.errors?.length) {
    throw new Error(`GraphQL errors: ${JSON.stringify(json.errors, null, 2)}`);
  }
  return json.data;
}

// ---------------------------------------------------------------------------
// Books
// ---------------------------------------------------------------------------

describe('book query', () => {
  test('возвращает массив книг', async () => {
    const data = await gql(`{ books { id bookName } }`);
    assert.ok(Array.isArray(data.books), 'books should be an array');
    assert.ok(data.books.length > 0, 'books should not be empty');
  });

  test('в каждой книге есть обязательные скалярные поля.', async () => {
    const data = await gql(`{
      books {
        id
        osisName
        bookName
        shortName
        bookOrder
        testament
        slug
        chapterCount
        verseCount
        peopleCount
        placeCount
        bookDiv
      }
    }`);
    assert.equal(data.books.length, 66, 'Protestant canon has 66 books');
    for (const book of data.books) {
      assert.ok(book.id, `book.id missing for ${JSON.stringify(book)}`);
      assert.ok(book.bookName, `book.bookName missing for ${book.id}`);
      assert.ok(book.osisName, `book.osisName missing for ${book.id}`);
      assert.ok(book.slug, `book.slug missing for ${book.id}`);
      assert.ok(book.testament, `book.testament missing for ${book.id}`);
      assert.ok(typeof book.bookOrder === 'number', `book.bookOrder should be a number for ${book.id}`);
      assert.ok(book.chapterCount > 0, `book.chapterCount should be > 0 for ${book.id}`);
      assert.ok(book.verseCount > 0, `book.verseCount should be > 0 for ${book.id}`);
    }
  });

  test('Значения завета — только Старый Завет или Новый Завет.', async () => {
    const data = await gql(`{ books { id testament } }`);
    const valid = new Set(['Старый Завет', 'Новый Завет']);
    for (const book of data.books) {
      assert.ok(valid.has(book.testament), `Unexpected testament "${book.testament}" on book ${book.id}`);
    }
  });

  test('В книгах есть связанные главы.', async () => {
    const data = await gql(`{
      books {
        id
        bookName
        chapters { id osisRef }
      }
    }`);
    // В книге Генезис должно быть 50 глав.
    const genesis = data.books.find(b => b.bookName === 'Генезис');
    assert.ok(genesis, 'Генезис not found');
    assert.equal(genesis.chapters.length, 50, 'Генезис should have 50 chapters');
    for (const ch of genesis.chapters) {
      assert.ok(ch.id, 'chapter.id should be present');
      assert.ok(ch.osisRef, 'chapter.osisRef should be present');
    }
  });

  test('связаны с авторами (разрешение personLookup)', async () => {
    const data = await gql(`{
      books {
        id
        bookName
        writers { id name personLookup }
      }
    }`);
    // Книга Генезис написана Моисеем
    const genesis = data.books.find(b => b.bookName === 'Генезис');
    assert.ok(genesis, 'Генезис not found');
    assert.ok(genesis.writers.length > 0, 'Генезис should have at least one writer');
    const moses = genesis.writers.find(w => w.personLookup === 'moses_2108');
    assert.ok(moses, 'Moses should be listed as writer of Генезис');
  });
});

// ---------------------------------------------------------------------------
// Главы
// ---------------------------------------------------------------------------

describe('Запрос глав', () => {
  test('возвращает массив глав', async () => {
    const data = await gql(`{ chapters { id osisRef } }`);
    assert.ok(Array.isArray(data.chapters), 'chapters should be an array');
    assert.ok(data.chapters.length > 0, 'chapters should not be empty');
    // Протестантская Библия состоит из 1189 глав
    assert.ok(data.chapters.length >= 1189, `Expected >= 1189 chapters, got ${data.chapters.length}`);
  });

  test('В каждой главе есть обязательные поля', async () => {
    // Пример: просто проверьте небольшой фрагмент, чтобы ускорить тестирование.
    const data = await gql(`{
      chapters {
        id
        osisRef
        chapterNum
        slug
        peopleCount
        placesCount
      }
    }`);
    for (const ch of data.chapters.slice(0, 20)) {
      assert.ok(ch.id, `chapter.id missing`);
      assert.ok(ch.osisRef, `chapter.osisRef missing for ${ch.id}`);
      assert.ok(typeof ch.chapterNum === 'number', `chapterNum should be number for ${ch.id}`);
      assert.ok(ch.slug, `chapter.slug missing for ${ch.id}`);
    }
  });

  test('главы связаны между собой книгами.', async () => {
    const data = await gql(`{
      chapters {
        id
        osisRef
        book { id bookName }
      }
    }`);
    for (const ch of data.chapters.slice(0, 10)) {
      assert.ok(ch.book.length > 0, `chapter ${ch.id} (${ch.osisRef}) should have a linked book`);
      assert.ok(ch.book[0].bookName, `chapter ${ch.id} book should have bookName`);
    }
  });

  test('главы имеют правильно разрешенный счетчик WriteCount.', async () => {
    const data = await gql(`{
      chapters {
        id
        writerCount
      }
    }`);
    const withCount = data.chapters.filter(c => c.writerCount !== null);
    assert.ok(withCount.length > 0, 'At least some chapters should have writerCount');
    for (const ch of withCount.slice(0, 10)) {
      assert.ok(typeof ch.writerCount === 'number', `writerCount should be a number for ${ch.id}`);
      assert.ok(ch.writerCount >= 1, `writerCount should be >= 1 when present for ${ch.id}`);
    }
  });
});

// ---------------------------------------------------------------------------
// Стихи
// ---------------------------------------------------------------------------

describe('Запрос стихов', () => {
  test('возвращает массив стихов.', async () => {
    const data = await gql(`{ verses { id osisRef } }`);
    assert.ok(Array.isArray(data.verses), 'verses should be an array');
    // KJV имеет 31 102 стиха
    assert.ok(data.verses.length >= 31000, `Expected >= 31000 verses, got ${data.verses.length}`);
  });

  test('каждый выбранный стих имеет обязательные поля.', async () => {
    // Пример: все 31 102 стиха с их текстом превышают лимит ответа функции Netlify в 6 МБ (HTTP 502). Стихи
    const data = await gql(`{
      verses(limit: 20) {
        id
        osisRef
        verseNum
        verseText
        verseID
        status
      }
    }`);
    for (const v of data.verses.slice(0, 20)) {
      assert.ok(v.id, `verse.id missing`);
      assert.ok(v.osisRef, `verse.osisRef missing for ${v.id}`);
      assert.equal(v.verseText, "", `Public verse text must remain empty for ${v.id}`);
      assert.ok(v.verseNum, `verse.verseNum missing for ${v.id}`);
    }
  });

  test('связаны между книгой и главой', async () => {
    const data = await gql(`{
      verses {
        id
        osisRef
        book { id bookName }
        chapter { id osisRef }
      }
    }`);
    for (const v of data.verses.slice(0, 10)) {
      assert.ok(v.book.length > 0, `verse ${v.osisRef} should have a linked book`);
      assert.ok(v.chapter.length > 0, `verse ${v.osisRef} should have a linked chapter`);
    }
  });
});

// ---------------------------------------------------------------------------
// searchVerses
// ---------------------------------------------------------------------------

describe('Запрос searchVerses', () => {
  test('находит Иоанна 3:16 от osisRef', async () => {
    const data = await gql(`{ searchVerses(input: "John.3.16") { id osisRef verseText } }`);
    assert.ok(data.searchVerses.length > 0, 'Should find at least one verse');
    const verse = data.searchVerses.find(v => v.osisRef === 'John.3.16');
    assert.ok(verse, 'John.3.16 should be in results');
    assert.equal(verse.verseText, "");
  });

  test('публичный поиск не раскрывает текст стихов', async () => {
    const data = await gql(`{ searchVerses(input: "В начале") { id osisRef verseText } }`);
    assert.equal(data.searchVerses.length, 0);
  });

  test('результаты стихов включают людей и места', async () => {
    const data = await gql(`{
      searchVerses(input: "Gen.1.1") {
        osisRef
        verseText
        people { id name }
        places { id kjvName }
        peopleCount
        placesCount
      }
    }`);
    assert.ok(data.searchVerses.length > 0, 'Should find Gen.1.1');
    const v = data.searchVerses[0];
    assert.ok(typeof v.peopleCount === 'number', 'peopleCount should be a number');
    assert.ok(typeof v.placesCount === 'number', 'placesCount should be a number');
  });

  test('возвращает пустое значение для несуществующей ссылки', async () => {
    const data = await gql(`{ searchVerses(input: "ZZZNOMATCH99999") { id osisRef } }`);
    assert.equal(data.searchVerses.length, 0, 'Should return empty array for no match');
  });
});

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

describe('запрос людей', () => {
  test('возвращает массив людей', async () => {
    const data = await gql(`{ people { id name } }`);
    assert.ok(Array.isArray(data.people), 'people should be an array');
    assert.ok(data.people.length > 0, 'people should not be empty');
  });

  test('у каждого выбранного человека есть обязательные поля', async () => {
    const data = await gql(`{
      people {
        id
        name
        personLookup
        personID
        slug
        alphaGroup
        isProperName
      }
    }`);
    for (const p of data.people.slice(0, 20)) {
      assert.ok(p.id, `person.id missing`);
      assert.ok(p.name, `person.name missing for ${p.id}`);
      assert.ok(p.personLookup, `person.personLookup missing for ${p.id}`);
      assert.ok(p.slug, `person.slug missing for ${p.id}`);
    }
  });

  test('verseCount — неотрицательное число', async () => {
    const data = await gql(`{ people { id name verseCount } }`);
    for (const p of data.people.slice(0, 50)) {
      assert.ok(typeof p.verseCount === 'number', `verseCount should be a number for ${p.name}`);
      assert.ok(p.verseCount >= 0, `verseCount should be >= 0 for ${p.name}`);
    }
  });

  test('люди с элементомmemberOf связали группы.', async () => {
    const data = await gql(`{
      people {
        id
        name
        memberOf { id groupName }
      }
    }`);
    const withGroups = data.people.filter(p => p.memberOf.length > 0);
    assert.ok(withGroups.length > 0, 'Some people should belong to groups');
    for (const p of withGroups.slice(0, 5)) {
      for (const g of p.memberOf) {
        assert.ok(g.id, `group.id missing for group linked from ${p.name}`);
        assert.ok(g.groupName, `group.groupName missing for group linked from ${p.name}`);
      }
    }
  });

  test('семейные отношения разрешаются правильно.', async () => {
    const data = await gql(`{
      people {
        id
        name
        father { id name }
        mother { id name }
        children { id name }
        siblings { id name }
      }
    }`);
    // Исаак должен иметь Авраама в качестве отца и Сару в качестве матери.
    const isaac = data.people.find(p => p.name === 'Исаак');
    assert.ok(isaac, 'Isaac should be in the dataset');
    assert.ok(isaac.father.length > 0, 'Isaac should have a father');
    assert.equal(isaac.father[0].name, 'Авраам', 'Isaac\'s father should be Abraham');
  });

  test('birthYear и DeathYear являются целыми числами (ISO нумерация астрономических лет)', async () => {
    const data = await gql(`{
      people {
        id
        name
        birthYear
        deathYear
      }
    }`);
    // Оба поля должны быть нулевыми или целыми числами — ни в коем случае не строкой или массивом.
    for (const p of data.people) {
      if (p.birthYear !== null) {
        assert.equal(typeof p.birthYear, 'number', `birthYear should be a number for ${p.name}, got ${typeof p.birthYear}`);
        assert.ok(Number.isInteger(p.birthYear), `birthYear should be an integer for ${p.name}, got ${p.birthYear}`);
      }
      if (p.deathYear !== null) {
        assert.equal(typeof p.deathYear, 'number', `deathYear should be a number for ${p.name}, got ${typeof p.deathYear}`);
        assert.ok(Number.isInteger(p.deathYear), `deathYear should be an integer for ${p.name}, got ${p.deathYear}`);
      }
    }
    // Год рождения Адама -4003 (= 4004 г. до н. э. в астрономической нумерации ISO; docs/chronology-and-dates.md)
    const adam = data.people.find(p => p.name === 'Адам');
    assert.ok(adam, 'Adam should be in the dataset');
    assert.ok(adam.birthYear !== null, 'Adam should have a birthYear');
    assert.equal(adam.birthYear, -4003, `Adam's birthYear should be -4003 (= 4004 BC)`);
  });
});

// ---------------------------------------------------------------------------
// searchPeople
// ---------------------------------------------------------------------------

describe('searchPeople Запрос', () => {
  test('находит Моисея по имени', async () => {
    const data = await gql(`{ searchPeople(input: "Моисей") { id name personLookup slug } }`);
    assert.ok(data.searchPeople.length > 0, 'Should find at least one person');
    const moses = data.searchPeople.find(p => p.name === 'Моисей');
    assert.ok(moses, 'Moses should be in results');
    assert.ok(moses.slug, 'Moses should have a slug');
  });

  test('находит людей по также названному/альтернативному имени', async () => {
    // Иакова также называют Израилем
    const data = await gql(`{ searchPeople(input: "Израиль") { id name alsoCalled } }`);
    assert.ok(data.searchPeople.length > 0, 'Should find at least one person for "Израиль"');
  });

  test('Результаты поиска включают стихи', async () => {
    const data = await gql(`{
      searchPeople(input: "Моисей") {
        name
        verseCount
        verses { id osisRef }
      }
    }`);
    const moses = data.searchPeople.find(p => p.name === 'Моисей');
    assert.ok(moses, 'Moses should be found');
    assert.ok(moses.verseCount > 0, 'Moses verseCount should be > 0');
    assert.ok(moses.verses.length > 0, 'Moses verses should be non-empty');
  });

  test('возвращает пустые данные для несуществующего имени', async () => {
    const data = await gql(`{ searchPeople(input: "ZZZNOMATCH99999") { id name } }`);
    assert.equal(data.searchPeople.length, 0, 'Should return empty array for no match');
  });
});

// ---------------------------------------------------------------------------
// Места
// ---------------------------------------------------------------------------

describe('запрос мест', () => {
  test('возвращает массив мест', async () => {
    const data = await gql(`{ places { id kjvName } }`);
    assert.ok(Array.isArray(data.places), 'places should be an array');
    assert.ok(data.places.length > 0, 'places should not be empty');
  });

  test('каждое выбранное место имеет обязательные поля', async () => {
    const data = await gql(`{
      places {
        id
        kjvName
        placeLookup
        placeID
        slug
        alphaGroup
        displayTitle
        verseCount
      }
    }`);
    for (const p of data.places.slice(0, 20)) {
      assert.ok(p.id, `place.id missing`);
      assert.ok(p.kjvName, `place.kjvName missing for ${p.id}`);
      assert.ok(p.slug, `place.slug missing for ${p.id}`);
    }
  });

  test('места с координатами имеют допустимую широту/долготу', async () => {
    const data = await gql(`{
      places {
        id
        kjvName
        latitude
        longitude
      }
    }`);
    const withCoords = data.places.filter(p => p.latitude && p.longitude);
    assert.ok(withCoords.length > 0, 'Some places should have coordinates');
    for (const p of withCoords.slice(0, 20)) {
      const lat = parseFloat(p.latitude);
      const lon = parseFloat(p.longitude);
      assert.ok(!isNaN(lat), `latitude should be numeric for ${p.kjvName}: ${p.latitude}`);
      assert.ok(!isNaN(lon), `longitude should be numeric for ${p.kjvName}: ${p.longitude}`);
      assert.ok(lat >= -90 && lat <= 90, `latitude out of range for ${p.kjvName}: ${lat}`);
      assert.ok(lon >= -180 && lon <= 180, `longitude out of range for ${p.kjvName}: ${lon}`);
    }
  });

  test('verseCount — неотрицательное число', async () => {
    const data = await gql(`{ places { id kjvName verseCount } }`);
    for (const p of data.places.slice(0, 50)) {
      assert.ok(typeof p.verseCount === 'number', `verseCount should be a number for ${p.kjvName}`);
      assert.ok(p.verseCount >= 0, `verseCount should be >= 0 for ${p.kjvName}`);
    }
  });
});

// ---------------------------------------------------------------------------
// searchPlaces
// ---------------------------------------------------------------------------

describe('searchPlaces запрос', () => {
  test('находит Египет по названию', async () => {
    const data = await gql(`{
      searchPlaces(input: "Египет") {
        id
        kjvName
        placeLookup
        slug
        latitude
        longitude
      }
    }`);
    assert.ok(data.searchPlaces.length > 0, 'Should find at least one place');
    const egypt = data.searchPlaces.find(p => p.kjvName === 'Египет');
    assert.ok(egypt, 'Egypt should be in results');
    assert.ok(egypt.slug, 'Egypt should have a slug');
  });

  test('результаты поиска включают связанные стихи', async () => {
    const data = await gql(`{
      searchPlaces(input: "Иерусалим") {
        kjvName
        verseCount
        verses { id osisRef }
      }
    }`);
    const jerusalem = data.searchPlaces.find(p => p.kjvName === 'Иерусалим');
    assert.ok(jerusalem, 'Jerusalem should be found');
    assert.ok(jerusalem.verseCount > 0, 'Jerusalem verseCount should be > 0');
  });

  test('возвращает пустое значение для несуществующего места', async () => {
    const data = await gql(`{ searchPlaces(input: "ZZZNOMATCH99999") { id kjvName } }`);
    assert.equal(data.searchPlaces.length, 0, 'Should return empty array for no match');
  });
});

// ---------------------------------------------------------------------------
// События
// ---------------------------------------------------------------------------

describe('Запрос событий', () => {
  test('возвращает массив событий', async () => {
    const data = await gql(`{ events { id title } }`);
    assert.ok(Array.isArray(data.events), 'events should be an array');
    assert.ok(data.events.length > 0, 'events should not be empty');
  });

  test('Каждое выбранное событие имеет обязательные поля', async () => {
    const data = await gql(`{
      events {
        id
        title
        startDate
        sortKey
        eventID
        rangeFlag
      }
    }`);
    for (const e of data.events.slice(0, 20)) {
      assert.ok(e.id, `event.id missing`);
      assert.ok(e.title, `event.title missing for ${e.id}`);
    }
  });

  test('связаны с участниками, местами и стихами.', async () => {
    const data = await gql(`{
      events {
        id
        title
        participants { id name }
        locations { id kjvName }
        verses { id osisRef }
      }
    }`);
    const withParticipants = data.events.filter(e => e.participants.length > 0);
    assert.ok(withParticipants.length > 0, 'Some events should have participants');

    for (const e of withParticipants.slice(0, 5)) {
      for (const p of e.participants) {
        assert.ok(p.id, `participant.id missing in event "${e.title}"`);
        assert.ok(p.name, `participant.name missing in event "${e.title}"`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// PeopleGroups
// ---------------------------------------------------------------------------

describe('Запрос PeopleGroups', () => {
  test('возвращает массив групп.', async () => {
    const data = await gql(`{ peopleGroups { id groupName } }`);
    assert.ok(Array.isArray(data.peopleGroups), 'peopleGroups should be an array');
    assert.ok(data.peopleGroups.length > 0, 'peopleGroups should not be empty');
  });

  test('каждая группа имеет обязательные поля.', async () => {
    const data = await gql(`{
      peopleGroups {
        id
        groupName
      }
    }`);
    for (const g of data.peopleGroups) {
      assert.ok(g.id, `group.id missing`);
      assert.ok(g.groupName, `group.groupName missing for ${g.id}`);
    }
  });

  test('Группы имеют связанных участников.', async () => {
    const data = await gql(`{
      peopleGroups {
        id
        groupName
        members { id name }
      }
    }`);
    const withMembers = data.peopleGroups.filter(g => g.members.length > 0);
    assert.ok(withMembers.length > 0, 'Some groups should have members');

    const apostles = data.peopleGroups.find(g => g.groupName.includes('Apostle'));
    if (apostles) {
      assert.ok(apostles.members.length > 0, 'Apostles group should have members');
    }
  });

  test('eventDev разрешается правильно (поле event_dev).', async () => {
    const data = await gql(`{
      peopleGroups {
        id
        groupName
        eventsDev { id title }
      }
    }`);
    const withEvents = data.peopleGroups.filter(g => g.eventsDev.length > 0);
    assert.ok(withEvents.length > 0, 'Some groups should have eventsDev linked');
    for (const g of withEvents.slice(0, 3)) {
      for (const e of g.eventsDev) {
        assert.ok(e.id, `eventsDev item missing id in group "${g.groupName}"`);
        assert.ok(e.title, `eventsDev item missing title in group "${g.groupName}"`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Словарь Easton
// ---------------------------------------------------------------------------

describe('Easton query', () => {
  test('возвращает массив записей', async () => {
    const data = await gql(`{ easton { id termLabel } }`);
    assert.ok(Array.isArray(data.easton), 'easton should be an array');
    assert.ok(data.easton.length > 0, 'easton should not be empty');
  });

  test('каждая выбранная запись имеет обязательные поля', async () => {
    const data = await gql(`{
      easton {
        id
        dictLookup
        termLabel
        dictText
        itemNum
        index
        defId
        hasList
        termID
      }
    }`);
    for (const e of data.easton.slice(0, 20)) {
      assert.ok(e.id, `easton.id missing`);
      assert.ok(e.termLabel, `easton.termLabel missing for ${e.id}`);
      assert.ok(e.dictLookup, `easton.dictLookup missing for ${e.id}`);
    }
  });

  test('defId и hasList разрешают имена полей с подчеркиванием', async () => {
    // При этом проверяются исправления def_id → defId и has_list → hasList.
    const data = await gql(`{
      easton {
        id
        defId
        hasList
      }
    }`);
    const withDefId = data.easton.filter(e => e.defId !== null);
    assert.ok(withDefId.length > 0, 'Some Easton entries should have defId (from def_id field)');

    const withHasList = data.easton.filter(e => e.hasList !== null);
    assert.ok(withHasList.length > 0, 'Some Easton entries should have hasList (from has_list field)');
  });

  test('Записи Easton ссылаются на людей и места', async () => {
    const data = await gql(`{
      easton {
        id
        termLabel
        personLookup { id name }
        placeLookup { id kjvName }
      }
    }`);
    const withPeople = data.easton.filter(e => e.personLookup.length > 0);
    const withPlaces = data.easton.filter(e => e.placeLookup.length > 0);
    assert.ok(withPeople.length > 0, 'Some Easton entries should link to people');
    assert.ok(withPlaces.length > 0, 'Some Easton entries should link to places');
  });
});

// ---------------------------------------------------------------------------
// Целостность отношений перекрестного типа
// ---------------------------------------------------------------------------

describe('Целостность отношений перекрестного типа', () => {
  test('Люди в стихах возвращаются к действительным записям о людях', async () => {
    const data = await gql(`{
      searchVerses(input: "Gen.1") {
        osisRef
        people { id name slug personLookup }
      }
    }`);
    const versesWithPeople = data.searchVerses.filter(v => v.people.length > 0);
    for (const v of versesWithPeople.slice(0, 5)) {
      for (const p of v.people) {
        assert.ok(p.id, `person.id missing in verse ${v.osisRef}`);
        assert.ok(p.name, `person.name missing in verse ${v.osisRef}`);
      }
    }
  });

  test('Места в стихах возвращаются к действительным Записи о местах', async () => {
    const data = await gql(`{
      searchVerses(input: "Exod.1.") {
        osisRef
        places { id kjvName latitude longitude }
      }
    }`);
    const versesWithPlaces = data.searchVerses.filter(v => v.places.length > 0);
    assert.ok(versesWithPlaces.length > 0, 'Exodus 1 should have linked places');
    for (const v of versesWithPlaces.slice(0, 5)) {
      for (const pl of v.places) {
        assert.ok(pl.id, `place.id missing in verse ${v.osisRef}`);
        assert.ok(pl.kjvName, `place.kjvName missing in verse ${v.osisRef}`);
      }
    }
  });

  test('Место рождения человека разрешаются как действительные Запись о месте', async () => {
    const data = await gql(`{
      searchPeople(input: "Моисей") {
        name
        birthPlace { id kjvName latitude longitude }
        deathPlace { id kjvName }
      }
    }`);
    const moses = data.searchPeople.find(p => p.name === 'Моисей');
    assert.ok(moses, 'Moses should be found');
    // У Моисея есть смертьМесто (гора Нево)
    if (moses.deathPlace.length > 0) {
      assert.ok(moses.deathPlace[0].id, 'Moses deathPlace should have an id');
      assert.ok(moses.deathPlace[0].kjvName, 'Moses deathPlace should have a kjvName');
    }
  });

  test('Участники событий и местоположения разрешаемы', async () => {
    const data = await gql(`{
      events {
        id
        title
        participants { id name verseCount }
        locations { id kjvName latitude longitude }
      }
    }`);
    const complete = data.events.filter(e => e.participants.length > 0 && e.locations.length > 0);
    assert.ok(complete.length > 0, 'Some events should have both participants and locations');

    for (const e of complete.slice(0, 3)) {
      for (const p of e.participants) {
        assert.ok(p.id, `participant id missing in event "${e.title}"`);
      }
      for (const l of e.locations) {
        assert.ok(l.id, `location id missing in event "${e.title}"`);
        assert.ok(l.kjvName, `location kjvName missing in event "${e.title}"`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Фильтр / где аргумент проверяет
// ---------------------------------------------------------------------------

describe('фильтр книг (где)', () => {
  test('фильтр по завету eq', async () => {
    const data = await gql(`{
      books(where: { testament: { eq: "Новый Завет" } }) {
        id bookName testament
      }
    }`);
    assert.equal(data.books.length, 27, 'NT has 27 books');
    for (const b of data.books) {
      assert.equal(b.testament, 'Новый Завет', `Expected NT, got "${b.testament}" for ${b.bookName}`);
    }
  });

  test('фильтр по bookDiv eq', async () => {
    const data = await gql(`{
      books(where: { bookDiv: { eq: "Пятикнижие" } }) {
        id bookName bookDiv
      }
    }`);
    assert.equal(data.books.length, 5, 'Пятикнижие has 5 books');
    for (const b of data.books) {
      assert.equal(b.bookDiv, 'Пятикнижие');
    }
  });

  test('фильтр по bookName содержит (без учета регистра)', async () => {
    const data = await gql(`{
      books(where: { bookName: { contains: "самуил" } }) {
        id bookName
      }
    }`);
    assert.ok(data.books.length >= 2, 'Should find 1 Samuel and 2 Samuel');
    for (const b of data.books) {
      assert.ok(b.bookName.toLowerCase().includes('самуил'), `Expected name to contain "самуил", got "${b.bookName}"`);
    }
  });

  test('фильтр по диапазону заказа', async () => {
    const data = await gql(`{
      books(where: { bookOrder: { gte: 1, lte: 5 } }) {
        id bookName bookOrder
      }
    }`);
    assert.equal(data.books.length, 5, 'Books 1-5 = Пятикнижие');
    for (const b of data.books) {
      assert.ok(b.bookOrder >= 1 && b.bookOrder <= 5);
    }
  });

  test('фильтр по slug eq', async () => {
    const data = await gql(`{
      books(where: { slug: { eq: "gen" } }) {
        id bookName slug
      }
    }`);
    assert.equal(data.books.length, 1, 'Only one book with slug "gen"');
    assert.equal(data.books[0].bookName, 'Генезис');
  });

  test('ограничение и смещение', async () => {
    const page1 = await gql(`{ books(limit: 5, offset: 0) { id bookOrder } }`);
    const page2 = await gql(`{ books(limit: 5, offset: 5) { id bookOrder } }`);
    assert.equal(page1.books.length, 5);
    assert.equal(page2.books.length, 5);
    // Страницы не должны перекрываться
    const ids1 = new Set(page1.books.map(b => b.id));
    for (const b of page2.books) {
      assert.ok(!ids1.has(b.id), 'Page 2 should not contain page 1 records');
    }
  });

  test('в сочетании, где + предел', async () => {
    const data = await gql(`{
      books(where: { testament: { eq: "Старый Завет" } }, limit: 5) {
        id bookName testament
      }
    }`);
    assert.equal(data.books.length, 5, 'limit: 5 should cap results');
    for (const b of data.books) {
      assert.equal(b.testament, 'Старый Завет');
    }
  });

  test('нет совпадения возвращает пустой массив', async () => {
    const data = await gql(`{
      books(where: { bookName: { eq: "ZZZNOMATCH" } }) { id }
    }`);
    assert.equal(data.books.length, 0);
  });
});

describe('фильтр событий (где)', () => {
  test('фильтр по заголовку содержит', async () => {
    const data = await gql(`{
      events(where: { title: { contains: "сотворение" } }) {
        id title
      }
    }`);
    assert.ok(data.events.length >= 1, 'Should find сотворение event(s)');
    for (const e of data.events) {
      assert.ok(e.title.toLowerCase().includes('сотворение'), `"${e.title}" does not contain "сотворение"`);
    }
  });

  test('фильтр по eventID eq', async () => {
    const data = await gql(`{
      events(where: { eventID: { eq: 1 } }) {
        id title eventID
      }
    }`);
    assert.equal(data.events.length, 1, 'eventID 1 should match exactly one event');
    assert.equal(data.events[0].eventID, 1);
    assert.ok(data.events[0].title, 'Event should have a title');
  });

  test('фильтр по заголовку eq Ограничение событий', async () => {
    const data = await gql(`{
      events(where: { title: { eq: "Сотворение всего" } }) {
        id title
      }
    }`);
    assert.equal(data.events.length, 1);
    assert.equal(data.events[0].title, 'Сотворение всего');
  });

  test('ограничение числа событий', async () => {
    const data = await gql(`{ events(limit: 10) { id title } }`);
    assert.equal(data.events.length, 10, 'limit: 10 should return exactly 10 events');
  });

  test('фильтр по идентификатору', async () => {
    // Сначала извлеките все события, чтобы получить реальный идентификатор
    const all = await gql(`{ events(limit: 1) { id title } }`);
    const targetId = all.events[0].id;
    const data = await gql(`{
      events(where: { id: { eq: "${targetId}" } }) {
        id title
      }
    }`);
    assert.equal(data.events.length, 1, 'id eq filter should match exactly one record');
    assert.equal(data.events[0].id, targetId);
  });
});

describe('фильтр людей (где)', () => {
  test('фильтр по гендерному eq', async () => {
    const data = await gql(`{
      people(where: { gender: { eq: "Женский" } }, limit: 20) {
        id name gender
      }
    }`);
    assert.ok(data.people.length > 0, 'Should find female people');
    for (const p of data.people) {
      assert.equal(p.gender, 'Женский', `Expected Female, got "${p.gender}" for ${p.name}`);
    }
  });

  test('фильтр по имени содержит', async () => {
    const data = await gql(`{
      people(where: { name: { contains: "мария" } }) {
        id name
      }
    }`);
    assert.ok(data.people.length > 0, 'Should find people named Mary');
    for (const p of data.people) {
      assert.ok(p.name.toLowerCase().includes('мария'), `"${p.name}" does not contain "мария"`);
    }
  });

  test('фильтр по диапазону verseCount', async () => {
    const data = await gql(`{
      people(where: { verseCount: { gte: 200 } }) {
        id name verseCount
      }
    }`);
    assert.ok(data.people.length > 0, 'Several key figures appear in >= 200 verses');
    for (const p of data.people) {
      assert.ok(p.verseCount >= 200, `${p.name} verseCount ${p.verseCount} should be >= 200`);
    }
    // Моисей, Давид и Иисус должны быть здесь
    const names = data.people.map(p => p.name);
    assert.ok(names.includes('Моисей') || names.includes('Иисус') || names.includes('Давид'),
      'Major figures should appear when filtering verseCount >= 200');
  });

  test('фильтр по slug eq', async () => {
    const data = await gql(`{
      people(where: { slug: { eq: "moses_2108" } }) {
        id name slug
      }
    }`);
    assert.equal(data.people.length, 1);
    assert.equal(data.people[0].name, 'Моисей');
  });

  test('фильтр по isProperName eq true', async () => {
    const data = await gql(`{
      people(where: { isProperName: { eq: true } }, limit: 20) {
        id name isProperName
      }
    }`);
    assert.ok(data.people.length > 0);
    for (const p of data.people) {
      assert.equal(p.isProperName, true, `${p.name} should have isProperName = true`);
    }
  });

  test('фильтр по неоднозначному eq true', async () => {
    const data = await gql(`{
      people(where: { ambiguous: { eq: true } }, limit: 10) {
        id name ambiguous
      }
    }`);
    // Могут быть или не быть неоднозначные люди — просто проверьте согласованность типов
    for (const p of data.people) {
      assert.equal(p.ambiguous, true, `${p.name} should be ambiguous`);
    }
  });
});

describe('фильтр мест (где)', () => {
  test('фильтр по FeatureType eq', async () => {
    const data = await gql(`{
      places(where: { featureType: { eq: "Водный объект" } }, limit: 20) {
        id kjvName featureType
      }
    }`);
    assert.ok(data.places.length > 0, 'Should find water features');
    for (const p of data.places) {
      assert.equal(p.featureType, 'Водный объект');
    }
  });

  test('фильтр по kjvName содержит', async () => {
    const data = await gql(`{
      places(where: { kjvName: { contains: "иордан" } }) {
        id kjvName
      }
    }`);
    assert.ok(data.places.length > 0, 'Should find places with "Jordan" in name');
    for (const p of data.places) {
      assert.ok(p.kjvName.toLowerCase().includes('иордан'));
    }
  });

  test('фильтр по kjvName eq', async () => {
    const data = await gql(`{
      places(where: { kjvName: { eq: "Иерусалим" } }) {
        id kjvName slug
      }
    }`);
    assert.ok(data.places.length >= 1, 'Jerusalem should exist');
    assert.ok(data.places.some(p => p.kjvName === 'Иерусалим'));
  });

  test('фильтр по verseCount gte', async () => {
    const data = await gql(`{
      places(where: { verseCount: { gte: 400 } }) {
        id kjvName verseCount
      }
    }`);
    assert.ok(data.places.length > 0, 'Major places should have >= 400 verses');
    for (const p of data.places) {
      assert.ok(p.verseCount >= 400, `${p.kjvName} verseCount ${p.verseCount} should be >= 400`);
    }
  });
});

describe('фильтр глав (где)', () => {
  test('фильтр по ChapterNum eq Фильтр', async () => {
    const data = await gql(`{
      chapters(where: { chapterNum: { eq: 1 } }, limit: 10) {
        id chapterNum osisRef
      }
    }`);
    assert.ok(data.chapters.length > 0, 'Chapter 1 exists in many books');
    for (const c of data.chapters) {
      assert.equal(c.chapterNum, 1);
    }
  });

  test('от osisRef содержит', async () => {
    const data = await gql(`{
      chapters(where: { osisRef: { contains: "Gen" } }) {
        id osisRef
      }
    }`);
    assert.equal(data.chapters.length, 50, 'Генезис has 50 chapters');
    for (const c of data.chapters) {
      assert.ok(c.osisRef.startsWith('Gen.'));
    }
  });

  test('фильтр по людямКоличество', async () => {
    const data = await gql(`{
      chapters(where: { peopleCount: { gte: 50 } }) {
        id osisRef peopleCount
      }
    }`);
    assert.ok(data.chapters.length > 0, 'Some chapters have many people');
    for (const c of data.chapters) {
      assert.ok(c.peopleCount >= 50);
    }
  });
});

describe('фильтр стихов (где)', () => {
  test('фильтр по osisRef eq', async () => {
    const data = await gql(`{
      verses(where: { osisRef: { eq: "Gen.1.1" } }) {
        id osisRef verseText
      }
    }`);
    assert.equal(data.verses.length, 1);
    assert.equal(data.verses[0].osisRef, 'Gen.1.1');
    assert.equal(data.verses[0].verseText, "");
  });

  test('фильтр по статусу eq', async () => {
    const all = await gql(`{ verses { id status } }`);
    const data = await gql(`{
      verses(where: { status: { eq: "publish" } }, limit: 5) {
        id status
      }
    }`);
    const expected = all.verses.filter(v => v.status === 'publish').slice(0, 5);
    assert.deepEqual(data.verses.map(v => v.id), expected.map(v => v.id));
    for (const v of data.verses) {
      assert.equal(v.status, 'publish');
    }
  });

  test('фильтр по диапазону годов', async () => {
    const data = await gql(`{
      verses(where: { yearNum: { gte: 30, lte: 33 } }, limit: 20) {
        id osisRef yearNum
      }
    }`);
    assert.ok(data.verses.length > 0, 'NT ministry years should have verses');
    for (const v of data.verses) {
      assert.ok(v.yearNum >= 30 && v.yearNum <= 33, `yearNum ${v.yearNum} out of range for ${v.osisRef}`);
    }
  });

  test('фильтр по verseText contains', async () => {
    const data = await gql(`{
      verses(where: { verseText: { contains: "так возлюбил Бог" } }) {
        id osisRef verseText
      }
    }`);
    assert.equal(data.verses.length, 0);
  });
});

describe('фильтр групп людей (где)', () => {
  test('фильтр по имени группы eq', async () => {
    const data = await gql(`{
      peopleGroups(where: { groupName: { eq: "Племя Левия" } }) {
        id groupName
      }
    }`);
    assert.equal(data.peopleGroups.length, 1);
    assert.equal(data.peopleGroups[0].groupName, 'Племя Левия');
  });

  test('фильтр по имени группы содержит', async () => {
    const data = await gql(`{
      peopleGroups(where: { groupName: { contains: "племя" } }) {
        id groupName
      }
    }`);
    assert.ok(data.peopleGroups.length > 0, 'Should find племена');
    for (const g of data.peopleGroups) {
      assert.ok(g.groupName.toLowerCase().includes('племя'));
    }
  });
});

describe('фильтр Easton (где)', () => {
  test('фильтр по termLabel eq', async () => {
    const data = await gql(`{
      easton(where: { termLabel: { eq: "Аарон" } }) {
        id termLabel dictText
      }
    }`);
    assert.ok(data.easton.length >= 1, 'Aaron entry should exist');
    assert.ok(data.easton.some(e => e.termLabel === 'Аарон'));
  });

  test('фильтр по типу соответствия eq', async () => {
    const data = await gql(`{
      easton(where: { matchType: { eq: "person" } }, limit: 10) {
        id termLabel matchType
      }
    }`);
    assert.ok(data.easton.length > 0);
    for (const e of data.easton) {
      assert.equal(e.matchType, 'person');
    }
  });

  test('фильтр по dictText содержит', async () => {
    const data = await gql(`{
      easton(where: { dictText: { contains: "Иерусалим" } }, limit: 5) {
        id termLabel dictText
      }
    }`);
    assert.ok(data.easton.length > 0, 'Some entries should mention Jerusalem');
    for (const e of data.easton) {
      assert.ok(e.dictText?.toLowerCase().includes('иерусалим'));
    }
  });
});

describe('Публичные данные и уточнения родственных связей', () => {
  test('сохраняет уточнение земного отцовства Иосифа и предполагаемого родства Марии', async () => {
    const data = await gql(`{ people(where: { slug: { eq: "jesus_905" } }) {
      father { slug name } fatherRelationType fatherRelationRefs
    } }`);
    const jesus = data.people[0];
    assert.equal(jesus.father[0].name, 'Иосиф');
    assert.equal(jesus.fatherRelationType, 'земной отец, не биологический');
    assert.ok(jesus.fatherRelationRefs.includes('Matt.1.16'));
    const mary = await gql(`{ people(where: { slug: { eq: "mary_1938" } }) {
      fatherRelationType fatherRelationRefs
    } }`);
    assert.equal(mary.people[0].fatherRelationType, 'предполагаемое родство, не названо прямо');
    assert.equal(mary.people[0].fatherRelationRefs, 'Luke.3.23');
  });
  test('словарные фрагменты людей и мест возвращаются как строки, а не вложенные списки', async () => {
    const data = await gql(`{
      people(limit: 100) { id dictText }
      places(limit: 100) { id dictText }
    }`);
    for (const entities of [data.people, data.places]) {
      assert.ok(entities.some(e => e.dictText.length > 0));
      for (const e of entities) {
        assert.ok(e.dictText.every(t => typeof t === 'string'), e.id);
      }
    }
  });
  test('все текстовые поля стиха остаются пустыми', async () => {
    for (const ref of ['Gen.1.1', 'John.3.16', 'Rev.22.21']) {
      const data = await gql(`{ verses(where: { osisRef: { eq: "${ref}" } }) {
        osisRef verseText mdText richText
      } }`);
      assert.equal(data.verses.length, 1);
      assert.equal(data.verses[0].osisRef, ref);
      for (const key of ['verseText', 'mdText', 'richText']) assert.equal(data.verses[0][key], '');
    }
  });
});

test('поиск мест учитывает проверенные альтернативные названия', async () => {
  const data = await gql(`{ searchPlaces(input: "Поле крови") { slug kjvName aliases } }`);
  assert.ok(data.searchPlaces.some(p => p.slug === 'akeldama_43' && p.kjvName === 'Акелдама'));
});

test('основание канонической связи отличается от исторической гипотезы', async () => {
  const d = await gql(`{ places(where: {slug: {eq: "bela_172"}}) {
    canonicalPlace { slug } canonicalPlaceBasis canonicalPlaceRefs
  } }`);
  assert.equal(d.places[0].canonicalPlace.slug, 'zoar_1271');
  assert.equal(d.places[0].canonicalPlaceBasis, 'прямо');
  assert.ok(d.places[0].canonicalPlaceRefs.includes('Gen.14.2'));
  const h = await gql(`{ places(where: {slug: {eq: "ptolemais_959"}}) {
    canonicalPlace { slug } canonicalPlaceBasis canonicalPlaceRefs
  } }`);
  assert.equal(h.places[0].canonicalPlace.slug, 'acco_15');
  assert.equal(h.places[0].canonicalPlaceBasis, 'историческое');
});

describe('Уникальные связанные объекты', () => {
  test('счетчики вычислены по различным ID, включая повторы в разных стихах', async () => {
    const data = await gql(`{
      chapters(where: { osisRef: { eq: "Josh.15" } }) {
        linkedPeopleCount linkedPlacesCount placesCount
        verses { people { id } places { id } }
      }
      books(where: { osisName: { eq: "Josh" } }) {
        linkedPeopleCount linkedPlacesCount
        verses { people { id } places { id } }
      }
    }`);
    assert.equal(data.chapters.length, 1);
    assert.equal(data.books.length, 1);
    for (const row of [data.chapters[0], data.books[0]]) {
      for (const [k, field] of [["people", "linkedPeopleCount"], ["places", "linkedPlacesCount"]]) {
        assert.equal(row[field], new Set(row.verses.flatMap(v => v[k].map(p => p.id))).size);
      }
    }
    assert.equal(data.chapters[0].linkedPlacesCount, 165);
    assert.equal(data.chapters[0].placesCount, 59, 'Исходный счетчик сохранен');
  });
  test('фильтры уникальных связанных объектов доступны и для книг, и для глав', async () => {
    const result = await gql(`{
      chapters(where: { linkedPlacesCount: { gte: 100 } }) { linkedPlacesCount }
      books(where: { linkedPeopleCount: { gte: 100 } }) { linkedPeopleCount }
    }`);
    assert.ok(result.chapters.length > 0 && result.books.length > 0);
    assert.ok(result.chapters.every(c => c.linkedPlacesCount >= 100));
    assert.ok(result.books.every(b => b.linkedPeopleCount >= 100));
  });
});
