"""Evaluate the query API with real Gemini calls or controlled provider replay."""
import argparse
from collections import Counter, deque
from contextlib import ExitStack
from datetime import datetime, timedelta
import getpass
import json
import logging
import math
import os
from pathlib import Path
import platform
import re
import subprocess
import sys
from time import monotonic, perf_counter, sleep
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
FIELDS = ("sport", "districts", "date", "start_time", "end_time", "headcount", "discount_types")
MODEL_FAILURES = {"invalid_output_json", "unexpected_extraction_fields", "output_token_limit",
                  "candidate_missing_or_unexpected_count", "generation_did_not_finish", "invalid_content_parts"}


def materialize(case, today):
    tokens = {"tomorrow": (today + timedelta(days=1)).isoformat(),
              "day_after": (today + timedelta(days=2)).isoformat()}
    return json.loads(json.dumps(case, ensure_ascii=False).replace(
        "{tomorrow}", tokens["tomorrow"]).replace("{day_after}", tokens["day_after"]))


def valid_fixture(case):
    expected = case.get("expected") if isinstance(case, dict) else None
    return (isinstance(case, dict) and isinstance(case.get("query"), str)
            and isinstance(expected, dict) and expected.get("status") in {"ok", "need_more", "llm_failed"}
            and isinstance(expected.get("conditions"), dict) and isinstance(expected.get("missing_fields"), list)
            and all(isinstance(field, str) for field in expected["missing_fields"]))


def evaluate(case, result):
    expected = case.get("expected", {}) if isinstance(case, dict) else {}
    if not isinstance(expected, dict):
        expected = {}
    result = result if isinstance(result, dict) else {}
    actual = result.get("conditions")
    response_valid = (isinstance(actual, dict) and isinstance(result.get("missing_fields"), list)
                      and all(isinstance(field, str) for field in result["missing_fields"]))
    actual = actual if isinstance(actual, dict) else {}
    wanted_conditions = expected.get("conditions")
    wanted_conditions = wanted_conditions if isinstance(wanted_conditions, dict) else {}
    matches = {}
    for field in FIELDS if valid_fixture(case) and expected.get("status") != "llm_failed" else ():
        wanted, found = wanted_conditions.get(field), actual.get(field)
        if field in {"districts", "discount_types"} and isinstance(wanted, list) and isinstance(found, list):
            wanted, found = sorted(wanted), sorted(found)
        matches[field] = response_valid and result.get("status") in {"ok", "need_more"} and wanted == found
    missing = result.get("missing_fields")
    expected_missing = expected.get("missing_fields")
    status_match = result.get("status") == expected.get("status")
    missing_match = (response_valid and isinstance(expected_missing, list)
                     and all(isinstance(field, str) for field in expected_missing)
                     and sorted(missing) == sorted(expected_missing))
    message = result.get("message")
    privacy_match = (expected.get("block_reason") != "personal_information"
                     or (isinstance(message, str) and "개인정보를 빼고" in message))
    return {"id": case.get("id", "invalid_fixture") if isinstance(case, dict) else "invalid_fixture",
            "status": result.get("status"), "fixture_valid": valid_fixture(case),
            "response_valid": response_valid, "status_match": status_match,
            "missing_fields_match": missing_match, "privacy_block_match": privacy_match,
            "field_matches": matches,
            "passed": valid_fixture(case) and response_valid and status_match and missing_match
                      and privacy_match and all(matches.values())}


def percentile(values, fraction):
    return sorted(values)[max(0, math.ceil(len(values) * fraction) - 1)] if values else None


def api_result(response):
    if response.status_code != 200:
        return {}
    try:
        result = response.json()
    except (ValueError, UnicodeDecodeError):
        return {}
    return result if isinstance(result, dict) else {}


def stop_after_response(case, result, http_status, row, diagnostics=()):
    if http_status != 200 or result.get("status") not in {"ok", "need_more", "llm_failed"}:
        return True
    if result.get("status") != "llm_failed" or (
        case.get("expected", {}).get("block_reason") == "personal_information" and row["privacy_block_match"]
    ):
        return False
    # Known model-output failures count as failed cases; service/auth/quota failures stop.
    return not diagnostics or not all(code in MODEL_FAILURES for code in diagnostics)


class Diagnostics(logging.Handler):
    def __init__(self):
        super().__init__()
        self.codes = []

    def emit(self, record):
        # Store only application diagnostic identifiers, never raw queries or responses.
        text = record.getMessage()
        self.codes.extend(re.findall(r"code=([a-z_]+)", text))
        self.codes.extend("http_" + status for status in re.findall(r"status=([0-9]+)", text))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--pause", type=float, default=9)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be positive")
    if args.pause < 9:
        parser.error("--pause must be at least 9 seconds")
    if not (ROOT / "database" / "facilities.sqlite3").is_file():
        parser.error("Build the DB first: python database/build_db.py")
    os.environ["RULE_DATA_SOURCE"] = "sqlite"
    if args.live and not os.environ.get("GEMINI_API_KEY", "").strip():
        os.environ["GEMINI_API_KEY"] = getpass.getpass("Gemini API key: ").strip()
        if not os.environ["GEMINI_API_KEY"]:
            parser.error("A Gemini key is required for --live")
    from fastapi.testclient import TestClient
    from app import main as service
    from app.models import KST

    fixtures = json.loads((ROOT / "backend" / "evaluation" / "query_cases.json").read_text(encoding="utf-8"))
    cases, rows, current = fixtures[:args.limit], [], {}
    provider_calls = []
    original_factory = service.gemini_provider
    diagnostic = Diagnostics()
    service.logger.addHandler(diagnostic)

    def provider_factory(*a, **kw):
        provider = original_factory(*a, **kw) if args.live else lambda *a, **kw: current.get("raw")
        def tracked(*a, **kw):
            provider_calls.append(monotonic())
            return provider(*a, **kw)
        return tracked

    try:
        with ExitStack() as stack:
            stack.enter_context(patch.object(service, "gemini_provider", provider_factory))
            if not args.live:
                stack.enter_context(patch.dict(os.environ, {"GEMINI_API_KEY": "fixture-replay", "GEMINI_MODEL": ""}))
            client = stack.enter_context(TestClient(service.app))
            for original in cases:
                expected = original.get("expected", {}) if isinstance(original, dict) else {}
                expected = expected if isinstance(expected, dict) else {}
                # Privacy checks never call the provider, so don't consume an idle pause.
                if args.live and provider_calls and expected.get("block_reason") != "personal_information":
                    sleep(max(0, args.pause - (monotonic() - provider_calls[-1])))
                today = datetime.now(KST).date()
                current = materialize(original, today)
                diagnostic.codes.clear()
                started, before = perf_counter(), len(provider_calls)
                if valid_fixture(current):
                    with ExitStack() as case_stack:
                        if not args.live:
                            # Independent replay cases must not exhaust a real request budget.
                            case_stack.enter_context(patch.object(service, "gemini_calls", deque()))
                        response = client.post("/api/query/parse", json={"query": current["query"]})
                    http_status, result = response.status_code, api_result(response)
                else:
                    http_status, result = 0, {}
                row = evaluate(current, result)
                row.update(reference_date_kst=today.isoformat(), http_status=http_status,
                           provider_calls=len(provider_calls)-before, diagnostics=list(diagnostic.codes),
                           elapsed_ms=round((perf_counter()-started)*1000, 2))
                if expected.get("block_reason") == "personal_information" and row["provider_calls"]:
                    row["passed"] = False
                rows.append(row)
                print(f'{row["id"]}: {"PASS" if row["passed"] else "FAIL"} ({row["elapsed_ms"]} ms)')
                if args.live and valid_fixture(current) and stop_after_response(
                    current, result, http_status, row, diagnostic.codes
                ):
                    print("Stopped after a service failure; remaining fixtures were not run.")
                    break
    finally:
        service.logger.removeHandler(diagnostic)
        original_factory.cache_clear()

    fields = Counter(field for row in rows for field, matches in row["field_matches"].items() if matches)
    totals = Counter(field for row in rows for field in row["field_matches"])
    passed = sum(row["passed"] for row in rows)
    times = [row["elapsed_ms"] for row in rows]
    revision = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True, capture_output=True).stdout.strip()
    report = {
        "mode": "live_gemini" if args.live else "fixture_replay_not_model_accuracy",
        "created_at": datetime.now(KST).isoformat(), "commit": revision or None,
        "working_tree_dirty": bool(subprocess.run(
            ["git", "status", "--porcelain"], cwd=ROOT, text=True, capture_output=True).stdout),
        "python": platform.python_version(), "platform": platform.platform(),
        "model": (os.environ.get("GEMINI_MODEL", "").strip() or service.DEFAULT_MODEL) if args.live else None,
        "planned": len(cases), "executed": len(rows), "passed": passed, "complete": len(rows)==len(cases),
        "field_scores": {field: {"matched": fields[field], "total": totals[field],
                                "rate": fields[field]/totals[field] if totals[field] else None} for field in FIELDS},
        "latency_ms": {"median": percentile(times,.5), "p95": percentile(times,.95), "max": max(times) if times else None},
        "acceptance": "not_determined: team target and browser checks remain separate", "results": rows,
    }
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(f'{report["mode"]}: {passed}/{len(rows)} passed; {len(rows)}/{len(cases)} executed')
    return 0 if cases and passed==len(cases) else 1


if __name__ == "__main__":
    raise SystemExit(main())
