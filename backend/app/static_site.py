"""Optionally serve the built frontend from the API's origin."""

import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.routing import Match, Mount
from starlette._utils import get_route_path


class FrontendMount(Mount):
    """Leave API routing (including partial method matches) to FastAPI."""

    def matches(self, scope):
        path = get_route_path(scope)
        if path == "/api" or path.startswith("/api/"):
            return Match.NONE, {}
        return super().matches(scope)


def mount_frontend(app: FastAPI) -> None:
    directory = os.getenv("FRONTEND_DIST_PATH", "").strip()
    if not directory:
        return
    path = Path(directory).resolve()
    if not (path / "index.html").is_file():
        raise RuntimeError("프론트 빌드가 없습니다. frontend에서 npm ci 및 npm run build를 실행하세요.")
    # Called after the API routes. Unknown paths stay 404 rather than returning index.html.
    app.router.routes.append(FrontendMount("/", app=StaticFiles(directory=path, html=True), name="frontend"))
