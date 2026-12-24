"""Проверки безопасного импорта на небольших искусственных данных."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import openpyxl

from import_gemini import HEADERS, KINDS, load_workbook, validate


class ImportGeminiTests(unittest.TestCase):
    def setUp(self):
        self.sid = "recExample"
        self.en = "Earth [Gen. 1:1](/gen#Gen.1.1)."
        self.ru = "Земля [Ген. 1:1](/gen#Gen.1.1)."
        self.row = ("1", self.sid, "a-1", "Earth", "Земля", "", self.en,
                    "Старый текст", "Ожидает вычитки", "", "")
        self.ref = {self.sid: self.row}
        self.origin = {self.sid: {"termID": "a-1", "dictText": self.en}}
        self.live = {self.sid: {"termID": "a-1", "dictText": "Старый текст"}}

    def check(self, row):
        with patch.dict(KINDS, {"easton": ("dictText","termID",1,"Easton.csv")}):
            return validate("easton", self.ref, {self.sid:row}, self.origin, self.live)

    def test_complete_row(self):
        rows, errors, warnings = self.check(self.row[:9]+(self.ru,""))
        self.assertEqual(rows[self.sid], self.ru)
        self.assertFalse(errors)
        self.assertFalse(warnings)

    def test_missing_translation(self):
        self.assertIn("missing_translation", [e["code"] for e in self.check(self.row)[1]])

    def test_changed_anchor(self):
        row = self.row[:9]+("Земля [Ген. 1:2](/gen#Gen.1.2).","")
        self.assertIn("markdown_targets_changed", [e["code"] for e in self.check(row)[1]])

    def test_changed_immutable_column(self):
        row = self.row[:2]+("modified",)+self.row[3:9]+(self.ru,"")
        self.assertIn("immutable_columns_changed", [e["code"] for e in self.check(row)[1]])

    def test_editorial_note_requires_review(self):
        _, errors, warnings=self.check(self.row[:9]+(self.ru,"Проверить термин"))
        self.assertFalse(errors)
        self.assertIn("editorial_note",[w["code"] for w in warnings])

    def test_duplicate_id(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"test.xlsx"
            w=openpyxl.Workbook();s=w.active;s.append(HEADERS["easton"]);s.append(self.row);s.append(self.row);w.save(p)
            with self.assertRaisesRegex(ValueError,"повторный ID"):
                load_workbook(p,"easton")

    def test_formula_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"test.xlsx"
            w=openpyxl.Workbook();s=w.active;s.append(HEADERS["easton"]);s.append(self.row[:9]+("=1+1",""));w.save(p)
            with self.assertRaisesRegex(ValueError,"формула"):
                load_workbook(p,"easton")

    def test_no_invented_body(self):
        self.en=""
        self.row=self.row[:6]+("",)+self.row[7:]
        self.ref={self.sid:self.row}
        self.origin[self.sid]["dictText"]=""
        _, errors, _=self.check(self.row[:9]+("Выдуманный текст",""))
        self.assertIn("invented_empty_source",[e["code"] for e in errors])


if __name__=="__main__":
    unittest.main()
