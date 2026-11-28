"""Check a deployed frontend/API without credentials or live Gemini requests."""

import argparse
from http.client import HTTPException
import json
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen


def read_resource(url, label):
    try:
        with urlopen(url, timeout=10) as response:
            return response.headers, response.read()
    except HTTPError as error:
        raise RuntimeError(f"{label} 검사 실패: HTTP {error.code}") from None
    except (URLError, TimeoutError, ConnectionError, HTTPException) as error:
        raise RuntimeError(f"{label} 연결 실패: {type(error).__name__}") from None


def check(base_url: str, timeout: int) -> None:
    base = base_url.rstrip("/") + "/"
    if urlsplit(base).scheme not in {"http", "https"}:
        raise ValueError("http 또는 https 주소를 입력하세요.")
    if timeout <= 0:
        raise ValueError("대기 시간은 0보다 커야 합니다.")
    deadline = time.monotonic() + timeout
    while True:
        try:
            with urlopen(urljoin(base, "api/health"), timeout=5) as response:
                health = json.load(response)
            if (isinstance(health, dict) and health.get("status") == "ok"
                    and type(health.get("facility_count")) is int and health["facility_count"] > 0):
                break
        except HTTPError as error:
            if 400 <= error.code < 500:
                raise RuntimeError(f"health 검사 실패: HTTP {error.code}") from None
        except (URLError, TimeoutError, ConnectionError, HTTPException, json.JSONDecodeError, UnicodeDecodeError):
            pass
        if time.monotonic() >= deadline:
            raise RuntimeError("서비스 준비 시간 초과") from None
        time.sleep(1)

    headers, data = read_resource(base, "화면")
    if "text/html" not in headers.get("Content-Type", ""):
        raise RuntimeError("화면 HTML 응답이 아닙니다.")
    try:
        html = data.decode("utf-8")
    except UnicodeDecodeError:
        raise RuntimeError("화면 HTML 인코딩이 올바르지 않습니다.") from None
    if 'id="root"' not in html:
        raise RuntimeError("React 화면이 없습니다.")
    assets = re.findall(r'(?:src|href)="(/assets/[^"?]+)', html)
    if not assets:
        raise RuntimeError("빌드된 화면 리소스가 없습니다.")
    for path in assets:
        read_resource(urljoin(base, path), "화면 리소스")
    _, data = read_resource(urljoin(base, "api/options"), "API 선택지")
    try:
        options = json.loads(data)
    except (ValueError, UnicodeDecodeError):
        raise RuntimeError("API 선택지 JSON이 올바르지 않습니다.") from None
    if not isinstance(options, dict) or not options.get("sports"):
        raise RuntimeError("실제 API 선택지가 없습니다.")
    print("PASS: health, frontend HTML/assets and API options share one origin")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base_url", help="예: http://127.0.0.1:8000")
    parser.add_argument("--timeout", type=int, default=60, help="서버 기동 대기 시간(초)")
    args = parser.parse_args()
    check(args.base_url, args.timeout)
