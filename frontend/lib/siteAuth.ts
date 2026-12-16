// 사이트 잠금(비밀번호) — proxy.ts와 /api/login이 같이 쓰는 순수 함수.
//
// ## 왜 잠그나 (2026-12-16)
//
// 주식 시세를 주는 공식 경로들이 전부 "제3자 제공 금지"를 조건으로 건다.
// - 한국거래소 OPEN API 약관: "API 이용자는 한국거래소로부터 제공받은 정보를 제3자에게
//   제공할 수 없다."
// - 금융위원회 주식시세(공공데이터포털): "상업적 목적 여부와 상관 없이 제3자 무단 제공 및
//   재배포가 엄격히 금지됩니다."
// - 한국투자증권 Open API: 본인 개인 목적(개인 고객 약관 원문은 포털이 403이라 못 읽었다).
// 예전엔 주소만 알면 누구나 볼 수 있었다. 데이터를 공식 경로로 옮겨도 사이트가 열려 있으면
// 그 자체가 제3자 제공이 되므로, 모든 화면을 비밀번호 뒤로 보낸다.
//
// ## 방식
//
// 비밀번호는 Vercel 환경변수 `SITE_PASSWORD`에만 있다. 로그인하면 비밀번호에서 만든 해시를
// HttpOnly 쿠키로 준다. 비밀번호를 바꾸면 해시가 달라져 기존 쿠키가 전부 무효가 된다.
// **환경변수가 없으면 잠긴 채로 둔다**(열어 두지 않는다) — 설정을 빠뜨린 게 조용히 공개로
// 이어지면 안 되기 때문이다.

export const SITE_AUTH_COOKIE = 'site_auth'

/** 쿠키 유지 기간 — 30일. 그 뒤에는 비밀번호를 다시 넣는다. */
export const SITE_AUTH_MAX_AGE = 30 * 24 * 60 * 60

/**
 * 비밀번호 없이 열리는 경로.
 * - `/login`, `/api/login`: 잠금을 푸는 입구.
 * - `/api/revalidate`, `/api/molit-proxy`: GitHub Actions(파이프라인)가 부르는 주소라 쿠키가 없다.
 *   둘 다 `REVALIDATE_TOKEN`으로 따로 잠겨 있다.
 * - `/robots.txt`: 검색엔진에 "수집하지 말라"를 알리는 파일이라 열려 있어야 읽힌다.
 */
const PUBLIC_PATHS = new Set(['/login', '/api/login', '/api/revalidate', '/api/molit-proxy', '/robots.txt'])

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname)
}

/** 비밀번호 → 쿠키에 넣을 값(SHA-256 16진수). 앞에 붙인 글자는 다른 곳의 해시와 섞이지 않게 하려는 것. */
export async function authToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`stock-screener-site-lock-v1:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** 길이가 같은 두 문자열을 끝까지 다 비교한다(앞에서 틀리면 바로 끝나는 비교는 걸린 시간으로 답이 샌다). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** 쿠키 값이 지금 비밀번호와 맞는가. 비밀번호가 설정 안 됐으면 항상 false(잠금 유지). */
export async function isAuthorized(cookieValue: string | undefined, password: string | undefined): Promise<boolean> {
  if (!password || !cookieValue) return false
  return safeEqual(cookieValue, await authToken(password))
}

/**
 * 로그인 뒤 돌아갈 주소. 바깥 사이트로 튕겨 보내는 데 쓰이지 않도록 같은 사이트 안의
 * 경로(`/`로 시작하고 `//`로 시작하지 않는 것)만 받는다.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/'
  if (raw.startsWith('/login') || raw.startsWith('/api/')) return '/'
  return raw
}
