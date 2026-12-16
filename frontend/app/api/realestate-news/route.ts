import { fetchNaverNews, NO_STORE_HEADERS } from '@/lib/naverNews'
import type { ParsedNewsItem } from '@/lib/news'

// 부동산 탭 상단 '관련 기사'. 예전엔 파이프라인(realestate_media.py)이 4시간마다 받아
// DB 표에 저장해 두고 화면이 그걸 읽었다. NAVER API HUB 약관 검색 API 특약 1.3이
// 검색 결과의 저장을 금지하고, 1.4의 예외(이력 조회 21일·개인화 24시간)에도 맞지 않아서
// 2026-12-16에 화면을 열 때마다 여기서 바로 부르도록 바꿨다. 다시 DB에 저장하지 말 것.

const QUERY = '부동산'
const NEWS_LIMIT = 8

export async function GET() {
  let news: ParsedNewsItem[] | null
  try {
    news = await fetchNaverNews(QUERY, NEWS_LIMIT)
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 502, headers: NO_STORE_HEADERS })
  }
  if (news === null) {
    return Response.json(
      { source: 'naver', news: [], error: 'NAVER_CLIENT_ID/SECRET 미설정' },
      { status: 200, headers: NO_STORE_HEADERS },
    )
  }
  return Response.json({ source: 'naver', news }, { headers: NO_STORE_HEADERS })
}
