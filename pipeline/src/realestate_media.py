"""부동산 관련 유튜브 링크 수집 — YouTube Data API.

주식 파이프라인·부동산 실거래 수집과 모두 분리해서 돈다
(.github/workflows/realestate_media.yml).

**네이버 뉴스는 더 이상 여기서 받지 않는다 (2026-12-16).** 예전엔 네이버 뉴스 검색
(NAVER API HUB)도 4시간마다 받아 `realestate_media` 표에 저장했는데, NAVER API HUB
서비스 이용약관(2026-10-07 시행) 「네이버 검색 API 서비스」 특약 1.3이 검색 결과를
"복사, 저장 또는 캐싱하는 행위"를 금지하고, 1.4가 허용하는 서버 보관 목적(이력 조회
21일·개인화 24시간)에도 맞지 않았다. 지금은 부동산 탭이 화면을 열 때마다
`frontend/app/api/realestate-news`로 바로 받는다. **여기에 네이버 뉴스 수집을 다시
붙이지 말 것** — `test_realestate_media.py`가 막는다.
"""

from __future__ import annotations

import html
import os

import requests

_YOUTUBE_SEARCH_URL = "https://www.googleapis.com/youtube/v3/search"
_TIMEOUT = 15

# 홈 화면 상단에 너무 많이 나열되지 않도록 상한.
VIDEO_MAX_RESULTS = 12


def fetch_videos(query: str = "부동산", max_results: int = VIDEO_MAX_RESULTS) -> tuple[list[dict], str]:
    """YouTube Data API v3 search.list. 반환은 (행 목록, 실패 사유)."""
    api_key = os.environ.get("YOUTUBE_API_KEY")
    if not api_key:
        return [], "no_api_key"

    try:
        resp = requests.get(
            _YOUTUBE_SEARCH_URL,
            params={
                "key": api_key,
                "q": query,
                "part": "snippet",
                "type": "video",
                "order": "relevance",
                # 최근 7일 이내 업로드만 — "요즘 이슈되는" 취지에 맞게 오래된
                # 영상이 relevance만으로 계속 상위에 남는 걸 막는다.
                "publishedAfter": _seven_days_ago_iso(),
                "maxResults": max_results,
                "regionCode": "KR",
                "relevanceLanguage": "ko",
            },
            timeout=_TIMEOUT,
        )
        resp.raise_for_status()
        items = resp.json().get("items") or []
    except Exception as exc:  # noqa: BLE001
        return [], f"http_error_{type(exc).__name__}"

    rows = []
    for item in items:
        video_id = (item.get("id") or {}).get("videoId")
        snippet = item.get("snippet") or {}
        if not video_id:
            continue
        thumbnails = snippet.get("thumbnails") or {}
        thumb = (thumbnails.get("medium") or thumbnails.get("default") or {}).get("url")
        rows.append({
            "media_type": "video",
            "title": html.unescape(snippet.get("title", "")),
            "url": f"https://www.youtube.com/watch?v={video_id}",
            "source": snippet.get("channelTitle"),
            "thumbnail_url": thumb,
            "published_at": snippet.get("publishedAt"),
        })
    return rows, "ok"


def _seven_days_ago_iso() -> str:
    from datetime import datetime, timedelta, timezone

    return (datetime.now(timezone.utc) - timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")
