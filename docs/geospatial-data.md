<a id="geospatial-data"></a>
# Геопространственные данные

Данные Theographic о местах доступны в двух формах: координаты и связи между местами в каждой записи и файлы GeoJSON для карт.

<a id="coordinates-on-place-records"></a>
## Координаты в записях о местах

`json/places.json` содержит координаты для 1 246 из 1 296 записей о местах.

| Поле | Описание |
|---|---|
| `latitude`, `longitude` | Лучшие из доступных координат, выбранные после сравнения совпадений OpenBible.info и Recogito. **Используйте их по умолчанию.** |
| `openBibleLat`, `openBibleLong` | Координаты из [OpenBible.info Bible Geocoding](https://www.openbible.info/geo/) |
| `recogitoLat`, `recogitoLon`, `recogitoUri` | Координаты и ссылка на географический справочник (Pleiades, GeoNames, DARE) из [Recogito](https://recogito.pelagios.org/) |
| `precision` | Соотношение координат с местом: `Precise`, `Center`, `Rough`, `Related-Within`, `Related-Surrounding` или `Unlocated`. Указано для 542 мест. |
| `featureType`, `featureSubType` | Классификация, например город, регион, водный объект / река |
| `canonicalPlace` | Указано, если запись содержит другое название места; основная запись перечисляет его в `otherNames`. Это поле заполнено в 256 записях. |
| `partOf`, `near` | Места, внутри или рядом с которыми находится данное место (территория племени для города, город для объекта, царство для территории); обратные связи находятся в `parts` и `nearby`. |
| `startYear`, `endYear` | Период существования мест, существовавших лишь определенное время, например трех царств |

Все поля координат — **строки** с десятичными градусами (WGS 84). Перед построением карты преобразуйте их в числа. В GeoJSON координаты расположены в порядке `[longitude, latitude]`.

<a id="geojson-files"></a>
## Файлы GeoJSON

<a id="geobible-placesgeojson"></a>
### `geo/bible-places.geojson`

Все библейские места представлены одной коллекцией FeatureCollection в [формате Linked Places](https://github.com/LinkedPasts/linked-places-format), проверенной по схеме LPF версии 1.2.2 проекта World Historical Gazetteer. В ней объединены записи о местах с данными Digital Manna, OpenBible.info, Pleiades, Wikidata и PeriodO. Используйте этот файл для работы с географическими справочниками или загрузки в [World Historical Gazetteer](https://whgazetteer.org/).

- **1 031 место.** Записи с другими названиями одного места объединены в один объект; каждое название сохраняет собственные ссылки и даты.
- **Все места библейские:** для каждого указана хотя бы одна ссылка на стих.
- **`geometry`:** для 1 025 мест указана точка с достоверностью `certainty` (`certain` или `less-certain`, по оценке OpenBible.info); царства представлены как MultiPoint их территорий; пять мест с неизвестными координатами имеют пустой GeometryCollection.
- **`when`:** начало каждого места по древнейшему свидетельству в Pleiades или первому упоминанию в хронологии Theographic, с указанием периода в Леванте по [PeriodO](https://perio.do/). Для царств также указан конец периода.
- **`names`:** 2 921 название с источниками, включая формы на древних языках из Pleiades.
- **`relations`:** 387 датированных связей «часть» и «рядом» со ссылками на стихи: города в уделах племен (Иошуа 13–19), места в Иерусалиме, новозаветные города в римских областях, территории объединенного Израильского царства, Северного царства и Иуды.
- **`links`:** Digital Manna, Theographic, OpenBible.info, Pleiades (258 мест) и Wikidata.

Сведения о сборке, принятых решениях и повторном создании файла находятся в ветке [`geo-pipeline`](https://github.com/robertrouse/theographic-bible-metadata/tree/geo-pipeline/geo).

<a id="geopauls_journeys_allgeojson"></a>
### `geo/pauls_journeys_all.geojson`

Коллекция FeatureCollection миссионерских путешествий Павла содержит 111 объектов: 44 остановки `Point` и 67 участков маршрутов `LineString`.

| Свойство | Описание |
|---|---|
| `Place Name` | Название остановки (для точек) |
| `Place ID` | `placeID` остановки в Theographic |
| `first`, `second`, `third`, `rome` | Ссылки на стихи (OSIS), связывающие остановку с первым, вторым и третьим путешествиями и плаванием в Рим |
| `route_id` | Идентификатор участка маршрута (для линий) |
| `Source Link` | Источник координат, обычно ссылка на Digital Atlas of the Roman Empire (DARE) |
| `Notes` | Редакторские примечания |
| `anchor`, `offset` | Параметры размещения подписей на карте |

Маршруты основаны на исследованиях, перечисленных в разделе о местах [библиографии источников](data-source-bibliography.md), в том числе работах Wilson (2009) и Thompson и Wilson (2016) о Малой Азии.
