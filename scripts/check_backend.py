"""Run isolated database/backend checks without changing service data or settings."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        configure = getattr(stream, "reconfigure", None)
        if configure is not None:
            configure(encoding="utf-8")
    env = os.environ.copy()
    env.update(PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
    for name in ("GEMINI_API_KEY", "GEMINI_MODEL", "RULE_DATA_SOURCE", "FRONTEND_DIST_PATH"):
        env.pop(name, None)
    # A disposable source copy also tests default SQLite startup safely.
    with TemporaryDirectory(prefix="facility-check-") as directory:
        checkout = Path(directory)
        ignored = shutil.ignore_patterns(
            ".env", ".env.*", ".venv*", "node_modules", "__pycache__", ".pytest_cache",
            "*.sqlite3", "*.sqlite3-*", "*.log",
        )
        for folder in ("backend", "database", "scripts"):
            if (ROOT / folder).is_dir():
                shutil.copytree(ROOT / folder, checkout / folder, ignore=ignored)
        env["PYTHONPATH"] = str(checkout / "backend")
        checks = [
            (checkout, ["database/build_db.py", "--db", str(checkout / "database/facilities.sqlite3")]),
            (checkout, ["database/audit_checks.py"]),
            (checkout / "backend", ["-c",
                "import importlib.util; assert importlib.util.find_spec('load') is None; "
                "from app.main import facilities; assert facilities; "
                "print('PASS: default SQLite startup without database/ on PYTHONPATH')"]),
            (checkout / "backend", ["-m", "pytest", "-q"]),
            (checkout, ["-m", "pytest", "-q", "database"]),
        ]
        print("임시 사본에서 검사합니다. 실제 서비스 DB와 환경파일은 변경하지 않습니다.", flush=True)
        for cwd, args in checks:
            print(f"\n[{cwd.relative_to(checkout)}] python {' '.join(args)}", flush=True)
            result = subprocess.run([sys.executable, *args], cwd=cwd, env=env, check=False)
            if result.returncode:
                return result.returncode
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
