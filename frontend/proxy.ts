import { NextResponse, type NextRequest } from 'next/server'
import { SITE_AUTH_COOKIE, isAuthorized, isPublicPath } from '@/lib/siteAuth'

// 사이트 잠금 — 왜 잠그는지와 방식은 lib/siteAuth.ts 머리말.
// 모든 화면과 API가 이 문을 지난다. 비밀번호 쿠키가 없으면 화면은 /login으로 보내고,
// API는 401로 막는다(API를 /login으로 보내면 화면이 HTML을 JSON으로 읽다 깨진다).
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (isPublicPath(pathname)) return NextResponse.next()

  const ok = await isAuthorized(request.cookies.get(SITE_AUTH_COOKIE)?.value, process.env.SITE_PASSWORD)
  if (ok) return NextResponse.next()

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: '로그인이 필요합니다' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }
  const login = new URL('/login', request.url)
  login.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(login)
}

export const config = {
  // 정적 파일(빌드 산출물·이미지·폰트)은 잠그지 않는다 — 로그인 화면 자체가 이걸 써야 그려진다.
  // 숫자 데이터는 전부 화면 HTML이나 /api/*로만 나가므로 정적 파일을 열어도 시세가 새지 않는다.
  matcher: ['/((?!_next/static|_next/image|fonts/|favicon\\.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp|woff2?)$).*)'],
}
