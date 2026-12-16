from datetime import date
from unittest.mock import MagicMock

import pytest

from pipeline.src import realestate_media_main as main_module


def _fake_db(monkeypatch):
    fake_db = MagicMock()
    fake_db.purge_realestate_news.return_value = 0
    monkeypatch.setattr(main_module.ScreenerDB, "from_env", classmethod(lambda cls: fake_db))
    return fake_db


def test_main_saves_video_rows_only(monkeypatch):
    monkeypatch.setattr(main_module, "load_dotenv", lambda: None)
    monkeypatch.setattr(main_module, "date", MagicMock(today=lambda: date(2026, 12, 16)))
    monkeypatch.setattr(
        main_module, "fetch_videos",
        lambda: ([{"media_type": "video", "title": "영상1", "url": "https://v"}], "ok"),
    )
    fake_db = _fake_db(monkeypatch)

    main_module.main()

    saved = fake_db.replace_realestate_media.call_args.args[0]
    assert saved == [
        {"media_type": "video", "title": "영상1", "url": "https://v", "collected_date": "2026-12-16"},
    ]


def test_main_purges_stored_naver_news_every_run(monkeypatch):
    """옛 실행이 저장해 둔 네이버 기사 행을 매번 먼저 지운다 — 약관 특약 1.3
    (검색 결과 저장 금지)·1.4(기간 경과 시 지체 없이 삭제)."""
    monkeypatch.setattr(main_module, "load_dotenv", lambda: None)
    monkeypatch.setattr(main_module, "fetch_videos", lambda: ([], "http_error_Timeout"))
    fake_db = _fake_db(monkeypatch)

    main_module.main()

    # 영상 수집이 실패해도 기사 행은 지운다.
    assert fake_db.purge_realestate_news.called


def test_main_purges_news_even_when_youtube_key_is_missing(monkeypatch):
    monkeypatch.setattr(main_module, "load_dotenv", lambda: None)
    monkeypatch.setattr(main_module, "fetch_videos", lambda: ([], "no_api_key"))
    fake_db = _fake_db(monkeypatch)

    with pytest.raises(SystemExit):
        main_module.main()

    assert fake_db.purge_realestate_news.called
    assert not fake_db.replace_realestate_media.called


def test_main_does_not_call_naver_at_all():
    """엔트리포인트가 네이버 뉴스 함수를 들고 있지 않다(다시 붙이면 저장이 된다)."""
    assert not hasattr(main_module, "fetch_news")
