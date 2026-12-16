"""공식 경로로 주식 데이터를 옮길 수 있는지 1분 만에 확인하는 진단 (2026-12-16).

`python -m src.official_sources_probe` · 워크플로 `.github/workflows/official_sources_probe.yml`.
**읽기만 하고 아무것도 저장하지 않는다.**

왜 만들었나
-----------
지금 국내 일봉·지수·수급·목표가·해외 시총 순위를 네이버의 **공개되지 않은 내부 주소**와
웹페이지에서 자동으로 가져온다. 네이버 일반 이용약관은 허락 없는 자동 수집을 금지하는
것으로 보도됐다. 그래서 "공식 경로(한국투자증권 Open API, 공공데이터포털)로 같은 값을
받을 수 있는가"를 **실제로 찍어서** 확인한다 — 문서에 TR ID가 있다고 해서 값이 오는
것은 아니고, 응답 키 이름도 문서와 다를 수 있다(CLAUDE.md 보고 규칙).

출력 규칙: 성공·실패를 판정하지 않고 (1) HTTP 상태 (2) KIS의 rt_cd·msg_cd·msg1
(3) 응답 구조(키 이름) (4) 첫 두 행을 그대로 찍는다. 값이 오는지·맞는지는 이 출력을
사람이 보고 정한다. 키·토큰은 찍지 않는다.
"""

from __future__ import annotations

import io
import json
import os
import time
import zipfile
from datetime import date, timedelta

import requests
from dotenv import load_dotenv

from . import kis_auth

KIS = "https://openapi.koreainvestment.com:9443"
TODAY = date.today()
D1 = (TODAY - timedelta(days=45)).strftime("%Y%m%d")
D2 = TODAY.strftime("%Y%m%d")


def _short(v, n: int = 60):
    s = json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v
    return s if len(s) <= n else s[:n] + "…"


def _show_rows(label: str, rows) -> None:
    if not isinstance(rows, list):
        if isinstance(rows, dict):
            print(f"    {label}: dict 키 {list(rows.keys())[:25]}")
            print(f"      값: { {k: _short(v, 24) for k, v in list(rows.items())[:12]} }")
        return
    print(f"    {label}: {len(rows)}행")
    if rows and isinstance(rows[0], dict):
        print(f"      키: {list(rows[0].keys())[:30]}")
        for r in rows[:2]:
            print(f"      행: { {k: _short(v, 20) for k, v in list(r.items())[:14]} }")


def kis_get(name: str, path: str, tr_id: str, params: dict) -> None:
    print(f"\n── {name}  [{tr_id}]  {path}")
    try:
        resp = requests.get(f"{KIS}{path}", headers=kis_auth.headers(tr_id), params=params, timeout=20)
    except Exception as exc:  # noqa: BLE001
        print(f"    요청 실패: {type(exc).__name__}: {exc}")
        return
    print(f"    HTTP {resp.status_code} · {len(resp.content)} bytes")
    try:
        data = resp.json()
    except ValueError:
        print(f"    JSON 아님: {resp.text[:200]!r}")
        return
    print(f"    rt_cd={data.get('rt_cd')!r} msg_cd={data.get('msg_cd')!r} msg1={data.get('msg1')!r}")
    print(f"    최상위 키: {list(data.keys())}")
    for k in ("output", "output1", "output2", "output3"):
        if k in data:
            _show_rows(k, data[k])
    time.sleep(0.6)  # 초당 호출 제한 여유


def probe_kis() -> None:
    print("=" * 90)
    print("1. 한국투자증권 Open API — 지금 네이버에서 받는 값을 대신할 후보")
    print("=" * 90)

    # 국내 일봉 — 지금은 FinanceDataReader(네이버 fchart)
    kis_get("국내주식 기간별시세(일봉) · SK하이닉스",
            "/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice", "FHKST03010100",
            {"FID_COND_MRKT_DIV_CODE": "J", "FID_INPUT_ISCD": "000660",
             "FID_INPUT_DATE_1": D1, "FID_INPUT_DATE_2": D2,
             "FID_PERIOD_DIV_CODE": "D", "FID_ORG_ADJ_PRC": "0"})

    # 코스피·코스닥 지수 일봉 — 지금은 네이버 siseJson
    for code, label in (("0001", "코스피"), ("1001", "코스닥")):
        kis_get(f"국내업종 기간별시세 · {label}",
                "/uapi/domestic-stock/v1/quotations/inquire-daily-indexchartprice", "FHKUP03500100",
                {"FID_COND_MRKT_DIV_CODE": "U", "FID_INPUT_ISCD": code,
                 "FID_INPUT_DATE_1": D1, "FID_INPUT_DATE_2": D2, "FID_PERIOD_DIV_CODE": "D"})

    # 외국인·기관 순매매 — 지금은 네이버 금융 frgn.naver
    kis_get("주식현재가 투자자 · SK하이닉스",
            "/uapi/domestic-stock/v1/quotations/inquire-investor", "FHKST01010900",
            {"FID_COND_MRKT_DIV_CODE": "J", "FID_INPUT_ISCD": "000660"})

    # 증권사 목표주가 — 지금은 WISEreport(네이버 종목 화면 속 페이지)
    kis_get("국내주식 종목투자의견 · SK하이닉스",
            "/uapi/domestic-stock/v1/quotations/invest-opinion", "FHKST663300C0",
            {"FID_COND_MRKT_DIV_CODE": "J", "FID_COND_SCR_DIV_CODE": "16633",
             "FID_INPUT_ISCD": "000660", "FID_INPUT_DATE_1": D1, "FID_INPUT_DATE_2": D2})

    # 미국 시총 순위(러셀3000 대용) — 지금은 네이버 api.stock.naver.com
    # 1차 실행(2026-12-16)에서 rt_cd='2' "ERROR INPUT FIELD NOT FOUND [CURR_GB]"가 왔다 —
    # 통화구분(0=현지통화)을 넣어 다시 본다. 몇 행씩 주는지·다음 쪽(KEYB)이 있는지도 찍는다.
    kis_get("해외주식 시가총액순위 · 나스닥",
            "/uapi/overseas-stock/v1/ranking/market-cap", "HHDFS76350100",
            {"EXCD": "NAS", "CURR_GB": "0", "VOL_RANG": "0", "KEYB": "", "AUTH": ""})

    # 미국 지수 일봉 — 지금은 yfinance(^DJI·^IXIC·^GSPC)
    for code, label in ((".DJI", "다우"), ("COMP", "나스닥"), ("SPX", "S&P500")):
        kis_get(f"해외 지수 기간별시세 · {label}",
                "/uapi/overseas-price/v1/quotations/inquire-daily-chartprice", "FHKST03030100",
                {"FID_COND_MRKT_DIV_CODE": "N", "FID_INPUT_ISCD": code,
                 "FID_INPUT_DATE_1": D1, "FID_INPUT_DATE_2": D2, "FID_PERIOD_DIV_CODE": "D"})


def probe_kis_master() -> None:
    """국내 종목 목록·시총·업종 — 지금은 FinanceDataReader(KRX 정보데이터시스템 화면).
    KIS가 공개 배포하는 종목 마스터 파일에 그 값이 있는지 본다(미국 한글명은 이미 여기서 받는다)."""
    print("\n" + "=" * 90)
    print("2. KIS 종목 마스터 파일 — 국내 종목 목록·시총·업종 후보")
    print("=" * 90)
    url = "https://new.real.download.dws.co.kr/common/master/kospi_code.mst.zip"
    try:
        resp = requests.get(url, timeout=60)
        print(f"  HTTP {resp.status_code} · {len(resp.content)} bytes")
        with zipfile.ZipFile(io.BytesIO(resp.content)) as zf:
            raw = zf.read(zf.namelist()[0])
        lines = [ln for ln in raw.split(b"\n") if ln.strip()]
        print(f"  파일 {zf.namelist()[0]} · {len(lines)}줄")
        for ln in lines:
            if ln.startswith(b"000660"):
                txt = ln.decode("cp949", errors="replace").rstrip("\r")
                print(f"  000660 줄 길이 {len(txt)}자")
                print(f"  앞부분: {txt[:60]!r}")
                print(f"  끝 228자(고정폭 필드 구역): {txt[-228:]!r}")
                break
        else:
            print("  000660 줄을 못 찾음")
    except Exception as exc:  # noqa: BLE001
        print(f"  실패: {type(exc).__name__}: {exc}")


def probe_data_go_kr() -> None:
    """금융위원회_주식시세정보 — 공공데이터포털. 같은 계정 키(MOLIT_API_KEY)로 되는지 본다.
    데이터셋마다 활용신청이 따로라, 신청 안 했으면 '등록되지 않은 키' 류 응답이 정상이다."""
    print("\n" + "=" * 90)
    print("3. 공공데이터포털 금융위원회_주식시세정보")
    print("=" * 90)
    key = os.getenv("MOLIT_API_KEY", "")
    if not key:
        print("  MOLIT_API_KEY 없음 — 건너뜀")
        return
    from .realestate import normalize_service_key

    key = normalize_service_key(key)
    for path in (
        "/1160100/service/GetStockSecuritiesInfoService/getStockPriceInfo",
        "/1160100/service/GetStockSecuritiesInfoService/getStockPriceInfo_V2",
    ):
        try:
            resp = requests.get(
                f"https://apis.data.go.kr{path}",
                params={"serviceKey": key, "resultType": "json", "likeSrtnCd": "000660", "numOfRows": "3"},
                timeout=30,
            )
            body = resp.text.replace(key, "<KEY>")
            print(f"  {path}\n    HTTP {resp.status_code} · {len(resp.content)} bytes · 본문 앞: {body[:300]!r}")
        except Exception as exc:  # noqa: BLE001
            print(f"  {path}\n    실패: {type(exc).__name__}: {exc}")


def main() -> None:
    load_dotenv()
    print(f"기준일 {TODAY} · 조회 구간 {D1}~{D2}")
    if os.getenv("KIS_APP_KEY") and os.getenv("KIS_APP_SECRET"):
        probe_kis()
    else:
        print("KIS_APP_KEY/SECRET 없음 — KIS 점검 건너뜀")
    probe_kis_master()
    probe_data_go_kr()


if __name__ == "__main__":
    main()
