# geo/ — библейские места для карт

Два файла GeoJSON доступны для свободного использования по лицензии [CC BY-SA 4.0](../LICENSE). Подробнее см. [геопространственные данные](../docs/geospatial-data.md).

## `bible-places.geojson`

Упомянутые в Библии места представлены одной коллекцией FeatureCollection в [формате Linked Places](https://github.com/LinkedPasts/linked-places-format): 1 104 объекта, в том числе 1 057 точек, 3 MultiPoint и 44 пустые геометрии, в формате LPF версии 1.2.2 проекта World Historical Gazetteer. Коллекцию можно загрузить в [World Historical Gazetteer](https://whgazetteer.org/) или другой инструмент для работы с GeoJSON. Для каждого места указана хотя бы одна ссылка на стих.

| Элемент | Содержание |
|---|---|
| `@id` | `https://bible.helloao.org/api/c/places/<slug>.json` (API еще не запущен) |
| `properties.title` | Уникальное название, например «Антиохия (Сирийская)» |
| `properties.fclasses` | Класс LPF: P — поселение, L — регион, T — форма рельефа, H — водный объект, S — памятное место, R — маршрут |
| `geometry` | Точка `[lon, lat]` с оценкой достоверности `certainty` (`certain` / `less-certain`). Царства представлены как MultiPoint их территорий; неизвестные местоположения — пустой GeometryCollection |
| `when` | Первое свидетельство о месте: древнейшее упоминание в Pleiades или первое упоминание в библейском повествовании (по хронологии Theographic) с указанием периода [PeriodO](https://perio.do/). Для царств также указан конец периода |
| `names` | Проверенные варианты названий места с указанием источников, включая формы на древних языках; названия, употребленные лишь в части Библии, имеют собственные даты |
| `relations` | Датированные связи «часть» и «рядом» с другими местами со ссылками на стихи: города в уделах племен (Иошуа 13–19), места в Иерусалиме, новозаветные города в римских областях, территории объединенного Израильского царства, Северного царства и Иуды |
| `links` | Digital Manna, Theographic, OpenBible.info, Pleiades, Wikidata |

Годы указаны по астрономической системе ISO 8601: `-1094` соответствует 1095 году до н. э.

## `pauls_journeys_all.geojson`

Миссионерские путешествия Павла: 44 остановки и 67 участков маршрутов со ссылками на стихи для каждого путешествия. Поля описаны в разделе [геопространственных данных](../docs/geospatial-data.md#geopauls_journeys_allgeojson).

## Как создается `bible-places.geojson`

Файл создается на основе данных о местах из `json/` этого репозитория, Digital Manna, OpenBible.info, Pleiades, Wikidata и PeriodO. Скрипты сборки, редакторские решения об объединениях и датах, а также журналы синхронизации с Airtable находятся в ветке [`geo-pipeline`](https://github.com/robertrouse/theographic-bible-metadata/tree/geo-pipeline/geo).

Нашли ошибку? [Сообщите об исправлении данных](https://github.com/robertrouse/theographic-bible-metadata/issues/new?template=data-correction.yml).
