"""부동산 유튜브 링크 수집 엔트리포인트 — `python -m src.realestate_media_main`.

주식 파이프라인·부동산 실거래 수집과 모두 분리해서 4시간마다 돈다
(.github/workflows/realestate_media.yml). 이 수집이 실패해도 나머지 파이프라인은
영향받지 않는다.

**네이버 뉴스는 더 이상 받지도 저장하지도 않는다 (2026-12-16).** NAVER API HUB 약관
검색 API 특약 1.3(검색 결과 저장 금지) 때문이다 — 자세한 사정은 realestate_media.py
머리말. 이전 실행이 저장해 둔 기사 행은 매 실행 시작 때 지운다(영상 수집이 실패해도
지운다 — 기사 행이 남아 있으면 그 자체가 저장 상태다).
"""

from __future__ import annotations

import sys
from datetime import date

from dotenv import load_dotenv

from .db import ScreenerDB
from .realestate_media import fetch_videos


def main() -> None:
    # 워크플로는 시크릿을 pipeline/.env에 쓴다.
    load_dotenv()

    db = ScreenerDB.from_env()
    removed = db.purge_realestate_news()
    print(f"옛 네이버 기사 행 정리: {removed}건 삭제", flush=True)

    video_rows, video_reason = fetch_videos()

    if video_reason == "no_api_key":
        # 키가 없으면 이 실행은 아무것도 하지 않은 것과 같다. 조용히 넘기면
        # 초록불로 끝나 "다 됐다"로 보인다 — realestate_main.py의 MOLIT_API_KEY
        # 처리와 같은 이유로 여기서 멈춘다(기사 행 정리는 위에서 이미 했다).
        print("유튜브 수집 생략: YOUTUBE_API_KEY 미설정", flush=True)
        sys.exit(1)
    if video_reason != "ok":
        print(f"유튜브 수집 실패: {video_reason}", flush=True)
    else:
        print(f"유튜브 {len(video_rows)}건 수집", flush=True)

    today = date.today().isoformat()
    rows = [{**r, "collected_date": today} for r in video_rows]
    db.replace_realestate_media(rows)
    print(f"  → 총 {len(rows)}건 저장", flush=True)


if __name__ == "__main__":
    main()
