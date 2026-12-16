// 네이버 뉴스 검색(NAVER API HUB 검색 API) 호출 — 이 사이트에서 네이버 뉴스를 부르는 **유일한** 곳.
//
// ## 왜 한 곳에 모았나 — NAVER API HUB 서비스 이용약관 (2026-10-07 시행)
//
// 「네이버 검색 API 서비스」 특약이 지키라고 하는 것과, 이 파일이 그걸 지키는 방법:
//
// - 1.1 "네이버 검색결과를 제공하기 위한 목적으로만" 쓰고 "네이버 검색결과임을 표시"
//   → 화면(StockNewsFeed)이 목록 머리에 항상 '네이버 검색결과'를 적는다.
// - 1.2 "독립적으로, 가공 없이 노출" · "원본의 출처를 표시하고 원본으로 이동할 수 있는 링크"
//   → 순서를 바꾸거나 걸러내지 않고 받은 그대로 보여 준다. 링크는 원문 기사(originallink)를
//     먼저 쓴다(lib/news.ts의 parseNaverItems). 제목의 <b> 강조 태그만 벗긴다 — 태그를
//     글자 그대로 찍으면 화면이 깨지기 때문이고, 내용은 건드리지 않는다.
// - 1.3 "복사, 저장 또는 캐싱하는 행위" 금지 → **서버에 저장도 캐시도 하지 않는다.**
//   예전엔 서버가 1시간 캐시했고(호출을 아끼려고), 부동산 뉴스는 DB 표에 4시간씩 저장했다.
//   1.4가 허용하는 서버 보관 목적은 '이력 조회(21일)'와 '개인화(24시간)'뿐이라 둘 다
//   맞지 않았다. 지금은 화면을 열 때마다 새로 부른다. 브라우저가 화면에 띄워 둔 목록은
//   1.4의 '기기 보관(새 질의 시까지, 최대 24시간)'에 해당한다.
// - 1.3 "데이터를 AI에 입력하거나 학습, 개선, 평가 및 노출 등에 활용" 금지 → 이 데이터를
//   어떤 AI에도 넘기지 않는다. 로그에 기사 제목을 찍지 않는 것도 같은 이유다(로그를 AI가
//   읽을 수 있다). **AI 요약 같은 기능을 여기에 붙이면 안 된다.**
// - 1.3 "검색결과가 표시되는 페이지에 광고" 금지 → 사이트에 광고가 없다. 붙이면 안 된다.
//
// 호출량: 검색 API는 월 775,000건까지 무료이고 하루 25,000건에서 막힌다(2026-12-16 요금표,
// 유료 구간 없음). 캐시를 뺀 뒤에도 개인용 사이트의 호출은 하루 수십 건 수준이다.

import { connection } from 'next/server'
import { parseNaverItems, type NaverNewsItem, type ParsedNewsItem } from '@/lib/news'

const NAVER_NEWS_URL = 'https://naverapihub.apigw.ntruss.com/search/v1/news'

/** 응답에 붙이는 헤더 — 브라우저·CDN 어디에도 결과를 남기지 않는다(약관 1.3). */
export const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' }

/**
 * 네이버 뉴스 검색. 키가 없으면 null(호출부가 "키 미설정"으로 응답한다).
 *
 * `connection()`을 먼저 부르는 이유: 이 프로젝트는 Cache Components를 켜 두어서, 요청
 * 정보를 하나도 안 읽는 라우트는 **빌드할 때 미리 실행돼 결과가 파일로 남을 수 있다.**
 * 그러면 약관이 금지하는 저장이 된다. connection()은 "실제 요청이 올 때만 실행"을 보장한다.
 */
export async function fetchNaverNews(query: string, display: number): Promise<ParsedNewsItem[] | null> {
  await connection()
  const clientId = process.env.NAVER_CLIENT_ID
  const clientSecret = process.env.NAVER_CLIENT_SECRET
  if (!clientId || !clientSecret) return null

  // sort=date: 최신순. 정확도순(sim)으로 받으면 몇 달 전 기사가 섞여 "최신 뉴스"가 아니게 된다.
  const url = `${NAVER_NEWS_URL}?query=${encodeURIComponent(query)}&display=${display}&sort=date`

  const resp = await fetch(url, {
    headers: {
      'X-NCP-APIGW-API-KEY-ID': clientId,
      'X-NCP-APIGW-API-KEY': clientSecret,
    },
    cache: 'no-store',
  })
  if (!resp.ok) throw new Error(`Naver News ${resp.status}`)

  const data: { items?: NaverNewsItem[] } = await resp.json()
  return parseNaverItems(data.items ?? [])
}
