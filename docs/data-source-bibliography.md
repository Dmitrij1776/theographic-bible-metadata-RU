<a id="data-source-bibliography"></a>
# Библиография источников данных

Здесь перечислены работы и наборы данных, на которые опирается Theographic, по соответствующим разделам. При публикации работы на основе Theographic указывайте и первоначальные источники и соблюдайте их лицензии.

<a id="passages"></a>
## Библейский текст

- **БКИ 2025.** Русский текст в полях `verses.verseText`, `mdText`, `richText` и `bkiMarkup` этого форка.
- **King James Version, Кембриджское издание 1769 года.** Текст стихов в исходном англоязычном проекте.

<a id="chronology-events-birth-and-death-years"></a>
## Хронология (события, годы рождения и смерти)

- Джонс, Флойд Нолен. *The Chronology of the Old Testament: A Return to the Basics* («Хронология Старого Завета: возвращение к основам»). Грин-Форест, Арканзас: Master Books. Первое издание — 1993; издание Master Books — 2004; 23-е издание — 2026. ISBN 978-1-61458-210-6 (электронное издание).
  - Бесплатный PDF: [«Хронология Старого Завета»](https://floydnolenjonesministries.com/wp-content/uploads/2026/07/floydnolenjonesministries_com_files_131144963.pdf).
  - [Хронологические схемы и связанные исследования](https://floydnolenjonesministries.com/chronology/).
  - **Основа для:** `startDate` событий Старого Завета и Евангелий, `birthYear` и `deathYear` людей.
- Этвуд, Тодд, ThM. Хронологические таблицы книги Деяний, предоставленные проекту. **Основа для:** дат событий в Деяниях.
- Торри, Р. А. *The Treasury of Scripture Knowledge* («Сокровищница знаний Писания», 1880), даты на полях по Ашеру. **Основа для:** `verses.yearNum`.
- Ашер, Джеймс. *The Annals of the World* («Летопись мира», 1650–1654). Основа хронологии Джонса и источник дат в *The Treasury of Scripture Knowledge*.

Соответствие источников полям описано в разделе [«Хронология и даты»](chronology-and-dates.md).

<a id="people"></a>
## Люди

*Люди, их родственные связи и отметки в стихах определялись по следующим источникам:*

- STEPBible. *TIPNR – Translators Individualised Proper Names with all References* («Индивидуализированные имена собственные с полным набором ссылок»). STEPBible.org, CC BY 4.0. [Имена собственные в STEPBible-Data на GitHub](https://github.com/STEPBible/STEPBible-Data/tree/master/Proper%20Nouns) (ранее — Tyndale Individualised Proper Names, Tyndale House).
- Marshall Genealogy. [marshallgenealogy.org/bible](https://marshallgenealogy.org/bible/index.htm) ([архивная копия](http://web.archive.org/web/20260412030941/https://marshallgenealogy.org/bible/index.htm); основной сайт не отвечал в октябре 2026 года).
- Complete Bible Genealogy. [complete-bible-genealogy.com](https://complete-bible-genealogy.com/).

<a id="dictionary"></a>
## Словарь

- Истон, М. Г. *Easton's Bible Dictionary* («Библейский словарь Истона», 1897). Текст извлечен из XML-издания Christian Classics Ethereal Library: [ccel.org/ccel/easton/ebd2.xml](https://www.ccel.org/ccel/easton/ebd2.xml). **Основа для:** таблицы `easton` и полей `dictText` / `dictionaryText` у людей и мест.

<a id="places"></a>
## Места

- OpenBible.info. *Bible Geocoding* («Геокодирование Библии»). [openbible.info/geo](https://www.openbible.info/geo/). **Основа для:** полей `openBibleLat`, `openBibleLong`, `esvName` и `comment` у мест.
- Pelagios Network. *Recogito*: связь мест с географическими справочниками GeoNames, Pleiades и Digital Atlas of the Roman Empire. [recogito.pelagios.org](https://recogito.pelagios.org/). **Основа для:** полей `recogito*`.
- Pleiades, географический справочник древних мест. [pleiades.stoa.org](https://pleiades.stoa.org/). **Основа для:** ссылок Pleiades, древних названий и дат первых свидетельств в `geo/bible-places.geojson`.
- Digital Manna. *Encyclopedia: Places* («Энциклопедия: места»). [digitalmanna.org](https://www.digitalmanna.org/encyclopedia/places). **Основа для:** определения записей об одном месте, названий, координат, списков стихов и примечаний о регионах в `geo/bible-places.geojson`.
- Wikidata. [wikidata.org](https://www.wikidata.org/). **Основа для:** ссылок Wikidata и дополнительных идентификаторов Pleiades в `geo/bible-places.geojson`.
- Штерн, Э. (ред.). *The New Encyclopedia of Archaeological Excavations in the Holy Land* («Новая энциклопедия археологических раскопок на Святой земле»). Иерусалим: Israel Exploration Society, 1993; периоды опубликованы в PeriodO: [n2t.net/ark:/99152/p0dkm29](http://n2t.net/ark:/99152/p0dkm29). **Основа для:** периодов PeriodO в датах мест в `geo/bible-places.geojson`.
- Гросснер, К., Янович, К. и Кесслер, К. *Linked Places Format* и схема проверки World Historical Gazetteer. [github.com/LinkedPasts/linked-places-format](https://github.com/LinkedPasts/linked-places-format). **Основа для:** структуры `geo/bible-places.geojson`.
- GeoNames. [geonames.org](https://www.geonames.org/).
- Уилсон, М. (2009). «Маршрут первого путешествия Павла в Писидийскую Антиохию». *New Testament Studies* 55(4), 471. [Текст статьи](https://www.academia.edu/15359253/_The_Route_of_Pauls_First_Journey_to_Pisidian_Antioch_).
- Томпсон, Г. и Уилсон, М. (2016). «Маршрут второго путешествия Павла в Малой Азии». *Tyndale Bulletin* 67.2, 217–246. [Текст статьи](https://www.academia.edu/31703977/THE_ROUTE_OF_PAULS_SECOND_JOURNEY_IN_ASIA_MINOR_IN_THE_STEPS_OF_ROBERT_JEWETT_AND_BEYOND).
- Херлбут, Дж. Л. *Rand McNally Bible Atlas* («Библейский атлас Rand McNally»). Чикаго: Rand McNally, 1962. [archive.org](https://archive.org/details/randmcnallybibl00krae).
- Бриско, Т. В. *Holman Bible Atlas* («Библейский атлас Holman»). Нэшвилл: Broadman & Holman, 1998.
- Центр картографии древнего мира Университета Северной Каролины. [awmc.unc.edu](https://awmc.unc.edu/).
- Альфельдт, Йохан. *Digital Atlas of the Roman Empire* («Цифровой атлас Римской империи», DARE). [dh.gu.se/dare](https://dh.gu.se/dare/). В `geo/pauls_journeys_all.geojson` указан ссылками `imperium.ahlfeldt.se`.
- Шайдель, Вальтер. *ORBIS: The Stanford Geospatial Network Model of the Roman World* («Стэнфордская геопространственная модель римского мира»). [orbis.stanford.edu](https://orbis.stanford.edu/).

<a id="map-design-vizbible-maps"></a>
### Оформление карт Viz.Bible

- Векторные тайлы созданы скриптами KlokanTech: [github.com/klokantech/roman-empire](https://github.com/klokantech/roman-empire).
- Стиль карты адаптирован из *North Star*, автор Нэт Слотер, Mapbox.
