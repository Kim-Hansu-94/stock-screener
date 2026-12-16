import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// NAVER API HUB 서비스 이용약관(2026-10-07 시행) 「네이버 검색 API 서비스」 특약을
// 코드가 계속 지키는지 소스 문자열로 고정한다. 동작 테스트로는 잡히지 않는다 —
// 캐시를 다시 켜도, 기사를 다시 DB에 넣어도 화면은 멀쩡하게 돌아가기 때문이다.
// (2026-12-16 전까지 실제로 서버 1시간 캐시 + 부동산 기사 DB 저장 상태였다.)

const root = join(__dirname, '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')

const NEWS_FILES = ['lib/naverNews.ts', 'app/api/stock-news/route.ts', 'app/api/realestate-news/route.ts']

describe('네이버 뉴스 — 약관 특약 1.3 (저장·캐싱 금지)', () => {
  it('네이버 호출은 no-store로만 한다', () => {
    expect(read('lib/naverNews.ts')).toContain("cache: 'no-store'")
  })

  it('**요청이 올 때만 실행된다** — 빌드 때 미리 돌아 결과가 파일로 남지 않게', () => {
    // Cache Components가 켜져 있어 요청 정보를 안 읽는 라우트(/api/realestate-news)는
    // 빌드 때 미리 실행될 수 있다. connection()이 그걸 막는다.
    expect(read('lib/naverNews.ts')).toMatch(/await connection\(\)/)
  })

  for (const f of NEWS_FILES) {
    it(`${f}에 서버·CDN 캐시 설정이 없다`, () => {
      const src = read(f)
      expect(src).not.toMatch(/revalidate\s*:/)
      expect(src).not.toMatch(/s-maxage/)
      expect(src).not.toMatch(/['"]use cache['"]/)
    })
  }

  it('네이버 뉴스 주소를 부르는 곳이 lib/naverNews.ts 하나뿐이다', () => {
    // 다른 파일이 직접 부르기 시작하면 위 규칙이 그 파일에는 안 걸린다.
    for (const f of ['app/api/stock-news/route.ts', 'app/api/realestate-news/route.ts']) {
      expect(read(f)).not.toContain('naverapihub')
    }
  })

  it('부동산 탭은 DB에서 영상만 읽는다 (기사는 저장하지 않는다)', () => {
    expect(read('lib/queries/realestate.ts')).toContain(".eq('media_type', 'video')")
  })
})

describe('네이버 뉴스 — 약관 특약 1.1·1.2 (네이버 검색결과 표시, 원문 링크)', () => {
  it("목록에 '네이버 검색결과'를 항상 표시한다", () => {
    const src = read('components/StockNewsFeed.tsx')
    expect(src).toContain("const SOURCE_LABEL = '네이버 검색결과'")
    // 기사가 있을 때만 붙이던 예전 조건이 돌아오면 안 된다.
    expect(src).not.toMatch(/news\.length > 0 && `· \$\{SOURCE_LABEL\}/)
  })
})
