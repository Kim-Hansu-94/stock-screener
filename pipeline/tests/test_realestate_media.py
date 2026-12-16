import pytest

from pipeline.src import realestate_media


def _fake_video_response(monkeypatch, items, status=200):
    class Resp:
        status_code = status

        def raise_for_status(self):
            if self.status_code >= 400:
                raise RuntimeError(f"HTTP {self.status_code}")

        def json(self):
            return {"items": items}

    def _get(*_a, **_k):
        return Resp()

    monkeypatch.setattr(realestate_media.requests, "get", _get)


def test_naver_news_is_not_collected_here_anymore():
    """**네이버 뉴스 수집을 이 모듈에 다시 붙이지 말 것.**

    NAVER API HUB 약관(2026-10-07 시행) 검색 API 특약 1.3이 검색 결과를 "복사,
    저장 또는 캐싱하는 행위"를 금지한다. 이 모듈의 결과는 DB 표에 저장되므로,
    네이버 뉴스를 여기서 받는 순간 저장이 된다(2026-12-16 전까지 실제로 그랬다).
    """
    from pathlib import Path

    src = Path(realestate_media.__file__).read_text(encoding="utf-8")
    assert not hasattr(realestate_media, "fetch_news")
    assert "naverapihub" not in src
    assert "NAVER_CLIENT" not in src


def test_fetch_videos_returns_no_api_key_reason_when_unset(monkeypatch):
    monkeypatch.delenv("YOUTUBE_API_KEY", raising=False)

    rows, reason = realestate_media.fetch_videos()

    assert rows == []
    assert reason == "no_api_key"


def test_fetch_videos_extracts_thumbnail_and_channel(monkeypatch):
    monkeypatch.setenv("YOUTUBE_API_KEY", "key")
    _fake_video_response(monkeypatch, [
        {
            "id": {"videoId": "abc123"},
            "snippet": {
                "title": "요즘 부동산 시장 총정리",
                "channelTitle": "부동산 채널",
                "publishedAt": "2026-09-01T00:00:00Z",
                "thumbnails": {"medium": {"url": "https://img.youtube.com/vi/abc123/mqdefault.jpg"}},
            },
        },
    ])

    rows, reason = realestate_media.fetch_videos()

    assert reason == "ok"
    assert rows == [{
        "media_type": "video",
        "title": "요즘 부동산 시장 총정리",
        "url": "https://www.youtube.com/watch?v=abc123",
        "source": "부동산 채널",
        "thumbnail_url": "https://img.youtube.com/vi/abc123/mqdefault.jpg",
        "published_at": "2026-09-01T00:00:00Z",
    }]


def test_fetch_videos_skips_items_without_video_id(monkeypatch):
    monkeypatch.setenv("YOUTUBE_API_KEY", "key")
    _fake_video_response(monkeypatch, [
        {"id": {}, "snippet": {"title": "채널 결과(비디오 아님)"}},
    ])

    rows, reason = realestate_media.fetch_videos()

    assert rows == []
    assert reason == "ok"
