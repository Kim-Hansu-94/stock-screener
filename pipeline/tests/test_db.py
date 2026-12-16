from collections import defaultdict
from unittest.mock import MagicMock

from pipeline.src.db import PipelineResult, ScreenerDB


def _client_with_per_table_mocks():
    """테이블 이름별로 다른 mock을 돌려주는 client.

    MagicMock 기본 동작은 client.table("a")와 client.table("b")가 같은 객체라
    "어느 테이블에 delete가 갔는지"를 구분할 수 없다.
    """
    tables: dict[str, MagicMock] = defaultdict(MagicMock)
    client = MagicMock()
    client.table.side_effect = lambda name: tables[name]
    return client, tables


def test_save_pipeline_result_writes_all_tables():
    client, tables = _client_with_per_table_mocks()
    db = ScreenerDB(client)

    # 종목의 "date"(2024-01-01)는 result.date(2024-01-02)와 일부러 다르게 주어,
    # save_pipeline_result가 종목 자체의 date를 result.date로 덮어쓰지 않는지 검증한다.
    result = PipelineResult(
        date="2024-01-02",
        market="KR",
        regime="bull",
        leading_sectors=["Semiconductors", "Auto"],
        screened_stocks=[{"ticker": "005930", "name": "Samsung", "sector": "Semiconductors",
                           "close": 70000, "market_cap": 4e14, "rsi": 45.0, "date": "2024-01-01"}],
        price_history=[{"ticker": "005930", "market": "KR", "date": "2024-01-02",
                         "open": 100, "high": 105, "low": 99, "close": 104, "volume": 1000}],
    )

    db.save_pipeline_result(result)

    assert {"market_regime", "leading_sectors", "screened_stocks",
            "stock_price_history"} <= set(tables)

    regime_call = tables["market_regime"].upsert.call_args_list[0]
    assert regime_call.args[0] == {"date": "2024-01-02", "market": "KR", "regime": "bull"}

    screened_call = tables["screened_stocks"].upsert.call_args_list[0]
    assert screened_call.args[0] == [{
        "market": "KR", "ticker": "005930", "name": "Samsung", "sector": "Semiconductors",
        "close": 70000, "market_cap": 4e14, "rsi": 45.0, "date": "2024-01-01",
    }]


def test_screened_stocks_are_replaced_not_merged():
    """같은 날 두 번 돌 때 지난 실행의 종목이 남지 않도록 그날 행을 먼저 지운다.

    upsert만 하면 PK가 겹치는 종목만 덮이고, 이번엔 조건을 만족하지 않아 빠진
    종목의 지난 행은 그대로 남아 유령처럼 화면에 계속 뜬다.
    """
    client, tables = _client_with_per_table_mocks()
    db = ScreenerDB(client)

    result = PipelineResult(
        date="2024-01-02", market="KR", regime="bull",
        leading_sectors=["Semiconductors"],
        screened_stocks=[{"ticker": "005930", "name": "Samsung", "sector": "Semiconductors",
                           "close": 70000, "market_cap": 4e14, "rsi": 45.0, "date": "2024-01-02"}],
    )

    db.save_pipeline_result(result)

    # 넣기 전에 그 시장·그 날짜를 지웠는지
    eq_chain = tables["screened_stocks"].delete.return_value.eq
    assert eq_chain.call_args_list[0].args == ("market", "KR")
    assert eq_chain.return_value.eq.call_args_list[0].args == ("date", "2024-01-02")
    assert tables["screened_stocks"].upsert.called

    # 주도 섹터도 같은 이유로 갈아끼운다 (섹터 수가 줄면 지난 rank가 남는다)
    assert tables["leading_sectors"].delete.called


def test_empty_screening_result_still_clears_the_day():
    """통과 종목이 0개여도 삭제는 수행한다.

    스크리닝 실패는 예외로 중단되므로, 여기에 도달했다는 건 '정상적으로 돌았는데
    조건을 만족하는 종목이 없었다'는 뜻이다. 그런데도 지난 실행 행을 남겨두면
    조건을 만족하지 않는 종목이 화면에 계속 뜬다.
    """
    client, tables = _client_with_per_table_mocks()
    db = ScreenerDB(client)

    result = PipelineResult(
        date="2024-01-02", market="KR", regime="bear",
        leading_sectors=[], screened_stocks=[], price_history=[],
    )

    db.save_pipeline_result(result)

    assert tables["screened_stocks"].delete.called
    assert not tables["screened_stocks"].upsert.called
    assert tables["leading_sectors"].delete.called
    assert not tables["leading_sectors"].upsert.called


def test_replace_opportunity_snapshot_clears_the_market_first():
    """스냅샷은 그 시장 행을 지우고 다시 넣는다.

    PK가 (ticker, market)이라 날짜가 없어서, 저장만 하면 이번에 빠진 종목의 지난 행이
    영구히 남는다. 예전에는 `computed_at < today`로 지웠는데 같은 날 기준이 바뀌면
    (코드 배포 후 재실행) 옛 행도 computed_at이 오늘이라 그 비교를 빠져나갔다.
    """
    client, tables = _client_with_per_table_mocks()
    db = ScreenerDB(client)

    db.replace_opportunity_snapshot("KR", [{"ticker": "005930", "market": "KR", "score": 0.8}])

    assert tables["opportunity_snapshot"].delete.return_value.eq.call_args_list[0].args == (
        "market", "KR",
    )
    assert tables["opportunity_snapshot"].upsert.called


def test_replace_opportunity_snapshot_does_nothing_when_empty():
    """빈 결과로는 지우지 않는다.

    호출부가 데이터 이상(밴드 계산 실패 등)으로 빈 목록에 도달할 수 있어서,
    여기서 지우면 일시적 문제가 종목발굴 탭을 통째로 비운다.
    """
    client, tables = _client_with_per_table_mocks()
    ScreenerDB(client).replace_opportunity_snapshot("KR", [])
    assert "opportunity_snapshot" not in tables


# ── 부동산 유튜브 (오늘의 스냅샷, 날짜별 이력 없음) ──────────────────────
# 네이버 기사는 2026-12-16부터 이 표에 넣지 않는다(약관상 검색 결과 저장 금지).

def test_replace_realestate_media_clears_the_table_first():
    client, tables = _client_with_per_table_mocks()
    db = ScreenerDB(client)

    db.replace_realestate_media([{"media_type": "video", "title": "제목", "url": "https://x"}])

    assert tables["realestate_media"].delete.return_value.neq.call_args_list[0].args == ("id", 0)
    assert tables["realestate_media"].upsert.called


def test_replace_realestate_media_does_nothing_when_empty():
    """양쪽 API가 다 실패해 빈 목록이면 지우지 않는다 — 일시적 오류로 화면이
    통째로 비는 것보다 어제 것이라도 남아 있는 게 낫다."""
    client, tables = _client_with_per_table_mocks()
    ScreenerDB(client).replace_realestate_media([])
    assert "realestate_media" not in tables


def test_purge_realestate_news_deletes_only_news_rows():
    client, tables = _client_with_per_table_mocks()
    ScreenerDB(client).purge_realestate_news()
    eq = tables["realestate_media"].delete.return_value.eq
    assert eq.call_args.args == ("media_type", "news")


# ── 월봉 적립 (일봉 600일 보관 전제) ──────────────────────────────────────
# 일봉이 보관 구간 밖으로 밀려나기 전에 월봉으로 남겨두는 호출이라, 조용히
# 빠지면 3년 고점이 몇 달 뒤에야 어긋난 채로 발견된다.

def test_accrue_long_monthly_calls_the_rpc():
    client = MagicMock()
    ScreenerDB(client).accrue_long_monthly()
    client.rpc.assert_called_once_with("accrue_long_monthly")


def test_accrue_long_monthly_failure_does_not_stop_the_pipeline(capsys):
    """적립이 실패해도 그날 스크리닝 전체를 죽이면 안 된다 (다음 실행에서 다시 적립된다)."""
    client = MagicMock()
    client.rpc.side_effect = RuntimeError("함수 미배포")

    ScreenerDB(client).accrue_long_monthly()  # 예외가 새어 나오면 실패

    assert "월봉 적립" in capsys.readouterr().out


# ── KR 신선도 조회 (아침 전체 실행이 저녁 --kr-only 결과와 중복 계산하지 않도록) ──

def test_get_latest_regime_date_returns_latest_date_for_market():
    client, tables = _client_with_per_table_mocks()
    db = ScreenerDB(client)

    query = tables["market_regime"].select.return_value.eq.return_value.order.return_value.limit.return_value
    query.execute.return_value = MagicMock(data=[{"date": "2024-03-01"}])

    assert db.get_latest_regime_date("KR") == "2024-03-01"
    tables["market_regime"].select.assert_called_once_with("date")
    tables["market_regime"].select.return_value.eq.assert_called_once_with("market", "KR")
    tables["market_regime"].select.return_value.eq.return_value.order.assert_called_once_with(
        "date", desc=True
    )


# ── stock_universe에서 티커만 뽑기 (US 재무건전성 전용 워크플로가 재사용) ──────

def test_get_universe_tickers_filters_by_index_and_market_cap():
    client, tables = _client_with_per_table_mocks()
    db = ScreenerDB(client)

    query = (
        tables["stock_universe"].select.return_value.eq.return_value
        .in_.return_value.gte.return_value.range.return_value
    )
    query.execute.return_value = MagicMock(data=[{"ticker": "AAPL"}, {"ticker": "MSFT"}])

    result = db.get_universe_tickers("US", ["NASDAQ100", "S&P500"], 2e9)

    assert result == ["AAPL", "MSFT"]
    tables["stock_universe"].select.assert_called_once_with("ticker")
    tables["stock_universe"].select.return_value.eq.assert_called_once_with("market", "US")
    tables["stock_universe"].select.return_value.eq.return_value.in_.assert_called_once_with(
        "index_membership", ["NASDAQ100", "S&P500"]
    )
    (
        tables["stock_universe"].select.return_value.eq.return_value
        .in_.return_value.gte.assert_called_once_with("market_cap", 2e9)
    )


def test_get_latest_regime_date_returns_none_when_no_rows():
    client, tables = _client_with_per_table_mocks()
    db = ScreenerDB(client)

    query = tables["market_regime"].select.return_value.eq.return_value.order.return_value.limit.return_value
    query.execute.return_value = MagicMock(data=[])

    assert db.get_latest_regime_date("KR") is None


def _recommendation_matches() -> list[dict]:
    return [
        {
            "ticker": "QBTS", "name": "D-Wave", "sector": "Technology",
            "close": 3.2, "similarity": 0.62, "drawdown_pct": 68.4,
            "days_since_low": 41, "vol_ratio": 1.35, "vcp": True, "ma_align": False, "higher_low": True,
            "volume_triggered": True,
        }
    ]


def test_save_recommendation_history_stores_features():
    """추천 시점의 계산 근거를 같이 남겨야 나중에 특성별로 성적을 쪼갤 수 있다."""
    client, tables = _client_with_per_table_mocks()
    tables["recommendation_history"].select.return_value.eq.return_value.execute.return_value.count = 0
    db = ScreenerDB(client)

    db.save_recommendation_history(_recommendation_matches(), "2026-09-14")

    row = tables["recommendation_history"].insert.call_args_list[0].args[0][0]
    assert row["score"] == 0.62
    assert row["drawdown_pct"] == 68.4
    assert row["days_since_low"] == 41
    assert row["vol_ratio"] == 1.35
    assert row["vcp"] is True
    assert row["ma_align"] is False
    assert row["higher_low"] is True
    assert row["volume_triggered"] is True
    assert row["rank"] == 1


def test_save_recommendation_history_falls_back_without_feature_columns():
    """마이그레이션 전이라 특성 컬럼이 없으면 기본 컬럼만으로 다시 넣는다.

    여기서 예외를 그냥 올리면 그날 추천이 통째로 안 남아 성적 표본에 구멍이 난다.
    """
    client, tables = _client_with_per_table_mocks()
    table = tables["recommendation_history"]
    table.select.return_value.eq.return_value.execute.return_value.count = 0
    table.insert.side_effect = [Exception("column \"vcp\" does not exist"), MagicMock()]
    db = ScreenerDB(client)

    db.save_recommendation_history(_recommendation_matches(), "2026-09-14")

    assert table.insert.call_count == 2
    retried = table.insert.call_args_list[1].args[0][0]
    assert "vcp" not in retried
    assert retried["ticker"] == "QBTS"
    assert retried["entry_price"] == 3.2
