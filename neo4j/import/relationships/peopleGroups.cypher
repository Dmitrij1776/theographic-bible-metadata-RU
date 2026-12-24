WITH "https://raw.githubusercontent.com/Dmitrij1776/theographic-bible-metadata-RU/master/json/peopleGroups.json" AS url
CALL apoc.load.json(url) YIELD value
MATCH (g:PeopleGroup {id: value.id})
WITH g, value

FOREACH (member IN value.fields.members |
  MERGE (m:Person {id: member})
  MERGE (m)-[:MEMBER_OF]->(g)
);
