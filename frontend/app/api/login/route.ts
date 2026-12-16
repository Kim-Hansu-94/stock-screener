import { NextRequest, NextResponse } from 'next/server'
import { SITE_AUTH_COOKIE, SITE_AUTH_MAX_AGE, authToken, safeEqual, safeNextPath } from '@/lib/siteAuth'

// 사이트 잠금 해제. 폼(application/x-www-form-urlencoded)으로 받아 쿠키를 주고 원래 화면으로 보낸다.
// 자바스크립트가 없어도 동작하도록 일반 폼 전송 + 리다이렉트로 만들었다.

const FAIL_DELAY_MS = 1000 // 틀렸을 때 1초 쉰다 — 비밀번호를 기계로 연달아 맞혀 보는 것을 늦춘다.

function backToLogin(req: NextRequest, error: string, next: string) {
  const url = new URL('/login', req.url)
  url.searchParams.set('error', error)
  if (next !== '/') url.searchParams.set('next', next)
  return NextResponse.redirect(url, { status: 303 })
}

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const password = String(form.get('password') ?? '')
  const next = safeNextPath(String(form.get('next') ?? '/'))

  const expected = process.env.SITE_PASSWORD
  if (!expected) return backToLogin(req, 'unset', next)

  const ok = password.length > 0 && safeEqual(await authToken(password), await authToken(expected))
  if (!ok) {
    await new Promise((r) => setTimeout(r, FAIL_DELAY_MS))
    return backToLogin(req, 'wrong', next)
  }

  const res = NextResponse.redirect(new URL(next, req.url), { status: 303 })
  res.cookies.set(SITE_AUTH_COOKIE, await authToken(expected), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SITE_AUTH_MAX_AGE,
  })
  return res
}
