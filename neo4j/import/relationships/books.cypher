WITH "https://raw.githubusercontent.com/Dmitrij1776/theographic-bible-metadata-RU/master/json/books.json" AS url
CALL apoc.load.json(url) YIELD value
MATCH (b:Book {id: value.id})
WITH b, value

FOREACH(chapter IN value.fields.chapters |
  MERGE (c:Chapter {id: chapter})
  MERGE (b)-[:CONTAINS]->(c)
);
