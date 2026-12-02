import os
from datetime import datetime

import pytest

# 기존 API 테스트는 가상 데이터(F001 등)를 기준으로 작성됐다. DB 경로는 test_sqlite_api.py에서 따로 검증한다.
# 셸에 RULE_DATA_SOURCE=sqlite가 설정돼 있어도 같은 결과가 나오도록 덮어쓴다.
os.environ["RULE_DATA_SOURCE"] = "sample"
# Deployment settings from a developer's shell must not affect test collection.
os.environ.pop("FRONTEND_DIST_PATH", None)


@pytest.fixture
def sqlite_reference_clock(monkeypatch):
    """Keep dated SQLite regulation scenarios reproducible after their use date.

    Only modules that request this fixture use this clock. Production validation
    and other tests of real/current dates are unchanged.
    """
    from app import models

    class ReferenceDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 11, 30, 12, tzinfo=tz)

    monkeypatch.setattr(models, "datetime", ReferenceDateTime)
