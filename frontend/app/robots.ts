import type { MetadataRoute } from 'next'

// 개인용 잠긴 사이트 — 검색엔진이 수집하지 않게 한다(lib/siteAuth.ts 머리말).
// proxy.ts가 이 파일만은 잠그지 않는다(열려 있어야 검색엔진이 읽는다).
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } }
}
