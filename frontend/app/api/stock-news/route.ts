import { NextRequest } from 'next/server'
import { fetchNaverNews, NO_STORE_HEADERS } from '@/lib/naverNews'
import type { ParsedNewsItem } from '@/lib/news'

// 카드에 한 번에 보여줄 기사 수. 감시 종목 카드는 이 개수를 그대로 노출한다.
const NEWS_LIMIT = 5

// 네이버 호출·약관 준수 규칙은 lib/naverNews.ts 한 곳에 있다. 여기서 캐시를 다시
// 켜면 안 된다(NAVER API HUB 약관 검색 API 특약 1.3 — 저장·캐싱 금지).

export async function GET(req: NextRequest) {
  const ticker = req.nextUrl.searchParams.get('ticker')
  const q = req.nextUrl.searchParams.get('q')?.trim()

  let searchQuery: string
  if (q && q.length > 0 && q.length <= 100) {
    searchQuery = q
  } else if (ticker && /^[A-Z]{1,6}(-[A-Z])?$/.test(ticker)) {
    searchQuery = ticker
  } else {
    return Response.json({ error: '유효하지 않은 파라미터' }, { status: 400, headers: NO_STORE_HEADERS })
  }

  // 검색어가 종목명 그 자체라(카드가 회사명을 그대로 넘김), 다른 분야와 이름이 겹치는
  // 종목은 무관한 기사가 섞여 들어온다 — 한화(한화이글스 야구단), 롯데(롯데자이언츠) 등.
  // "주가"를 붙여 증권 관련 기사로 좁힌다. 미장 티커(NVDA 등)도 마찬가지로 붙인다 —
  // 국내 기사는 보통 "엔비디아(NVDA) 주가..." 형태라 이 조합이 잘 맞고, 안 붙이면
  // 티커와 같은 약어를 쓰는 엉뚱한 기사가 걸린다. 검색어를 고치는 것이지 결과를 고치는
  // 것이 아니라 약관 1.2(가공 없이 노출)와 부딪히지 않는다.
  const effectiveQuery = `${searchQuery} 주가`

  let news: ParsedNewsItem[] | null
  try {
    news = await fetchNaverNews(effectiveQuery, NEWS_LIMIT)
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 502, headers: NO_STORE_HEADERS })
  }

  // 키가 없으면 기사 0건이 아니라 사유를 돌려준다 — 조용히 빈 목록을 주면
  // "이 종목은 뉴스가 없구나"로 오해하게 된다.
  if (news === null) {
    return Response.json(
      { ticker, source: 'naver', news: [], error: 'NAVER_CLIENT_ID/SECRET 미설정' },
      { status: 200, headers: NO_STORE_HEADERS },
    )
  }

  return Response.json({ ticker, source: 'naver', news }, { headers: NO_STORE_HEADERS })
}
