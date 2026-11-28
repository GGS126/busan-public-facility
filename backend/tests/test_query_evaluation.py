"""Guard evaluation conclusions against false passes and date-dependent fixtures."""
import importlib.util
import json
import sys
from datetime import date
from pathlib import Path
from unittest.mock import Mock

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "evaluate_query_parse.py"
spec = importlib.util.spec_from_file_location("query_evaluation", SCRIPT)
evaluation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(evaluation)


def test_fields_matching_does_not_hide_wrong_status_or_missing_question():
    case = {"id": "missing", "query": "테니스", "expected": {"status": "need_more",
            "conditions": {"sport": "tennis"}, "missing_fields": ["date"]}}
    result = {"status": "ok", "conditions": {"sport": "tennis"}, "missing_fields": []}
    row = evaluation.evaluate(case, result)
    assert all(row["field_matches"].values())
    assert not row["passed"]


def test_privacy_block_is_not_counted_as_seven_correct_extracted_fields():
    case = {"id": "privacy", "query": "테니스 문의 010-0000-0000", "expected": {"status": "llm_failed", "conditions": {},
            "missing_fields": [], "block_reason": "personal_information"}}
    row = evaluation.evaluate(case, {"status": "llm_failed", "conditions": {}, "missing_fields": [],
                                     "message": "개인정보를 빼고 다시 입력하거나 직접 입력해 주세요."})
    assert row["passed"]
    assert row["field_matches"] == {}


def test_provider_failure_is_not_a_successful_privacy_block():
    case = {"id": "privacy", "query": "테니스 문의 010-0000-0000", "expected": {"status": "llm_failed", "conditions": {},
            "missing_fields": [], "block_reason": "personal_information"}}
    row = evaluation.evaluate(case, {"status": "llm_failed", "conditions": {}, "missing_fields": [],
                                     "message": "조건을 추출하지 못했습니다. 직접 입력해 주세요."})
    assert not row["passed"]


def test_relative_date_expectations_cross_month_without_expiring():
    case = {"query": "{tomorrow}", "raw": {"date": "{day_after}"}}
    assert evaluation.materialize(case, date(2026, 11, 30)) == {
        "query": "2026-12-01", "raw": {"date": "2026-12-02"}}


def test_small_sample_p95_uses_nearest_rank():
    assert evaluation.percentile([10, 20, 200, 30], .95) == 200


@pytest.mark.parametrize("status,result", [(503, {}), (404, {}), (200, []), (200, None)])
def test_invalid_http_or_response_stops_the_evaluation(status, result):
    case = {"expected": {"status": "ok"}}
    actual = evaluation.api_result(Mock(status_code=status, json=Mock(return_value=result)))
    assert evaluation.stop_after_response(case, actual, status, {"privacy_block_match": True})


def test_privacy_provider_failure_stops_remaining_requests():
    case = {"expected": {"status": "llm_failed", "block_reason": "personal_information"}}
    assert evaluation.stop_after_response(case, {"status": "llm_failed"}, 200,
                                         {"privacy_block_match": False})


def test_model_output_failure_is_counted_without_stopping_other_cases():
    assert not evaluation.stop_after_response(
        {"expected": {"status": "ok"}}, {"status": "llm_failed"}, 200,
        {"privacy_block_match": True}, ["invalid_output_json", "invalid_output_json"])
    assert evaluation.stop_after_response(
        {"expected": {"status": "ok"}}, {"status": "llm_failed"}, 200,
        {"privacy_block_match": True}, ["http_429"])


def test_null_conditions_and_incomplete_fixture_produce_failed_rows():
    case = {"id": "bad", "query": "테니스", "expected": {"status": "ok", "conditions": {}}}
    row = evaluation.evaluate(case, {"status": "ok", "conditions": None})
    assert not row["passed"] and not row["fixture_valid"] and not row["response_valid"]


def test_invalid_fixture_still_writes_a_failure_report(tmp_path, monkeypatch):
    (tmp_path / "database").mkdir()
    (tmp_path / "database" / "facilities.sqlite3").touch()
    folder = tmp_path / "backend" / "evaluation"
    folder.mkdir(parents=True)
    (folder / "query_cases.json").write_text(json.dumps([
        {"id": "incomplete", "query": "tennis", "expected": {"status": "ok", "conditions": {}}}
    ]))
    output = tmp_path / "report.json"
    monkeypatch.setattr(evaluation, "ROOT", tmp_path)
    monkeypatch.setattr(sys, "argv", ["evaluate", "--output", str(output)])
    monkeypatch.setenv("RULE_DATA_SOURCE", "sample")
    assert evaluation.main() == 1
    report = json.loads(output.read_text(encoding="utf-8"))
    assert report["executed"] == 1 and report["passed"] == 0
    assert report["results"][0]["fixture_valid"] is False
