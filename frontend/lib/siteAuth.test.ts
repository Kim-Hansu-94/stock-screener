import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { authToken, isAuthorized, isPublicPath, safeEqual, safeNextPath } from './siteAuth'

describe('사이트 잠금 — 쿠키 검사', () => {
  it('같은 비밀번호는 같은 쿠키 값, 다른 비밀번호는 다른 값', async () => {
    expect(await authToken('a1')).toBe(await authToken('a1'))
    expect(await authToken('a1')).not.toBe(await authToken('a2'))
  })

  it('쿠키에 비밀번호 원문이 들어가지 않는다', async () => {
    expect(await authToken('my-secret')).not.toContain('my-secret')
  })

  it('맞는 쿠키만 통과한다', async () => {
    const good = await authToken('pw')
    expect(await isAuthorized(good, 'pw')).toBe(true)
    expect(await isAuthorized(good, 'pw2')).toBe(false) // 비밀번호를 바꾸면 기존 쿠키가 무효
    expect(await isAuthorized(undefined, 'pw')).toBe(false)
  })

  it('**비밀번호가 설정 안 됐으면 무조건 잠긴다** — 설정을 빠뜨린 게 공개로 이어지면 안 된다', async () => {
    expect(await isAuthorized(await authToken(''), undefined)).toBe(false)
    expect(await isAuthorized(await authToken(''), '')).toBe(false)
  })

  it('safeEqual은 길이·내용이 다 같을 때만 참', () => {
    expect(safeEqual('abc', 'abc')).toBe(true)
    expect(safeEqual('abc', 'abd')).toBe(false)
    expect(safeEqual('abc', 'abcd')).toBe(false)
  })
})

describe('사이트 잠금 — 열려 있는 경로', () => {
  it('로그인 입구와 파이프라인용 두 주소만 열려 있다', () => {
    for (const p of ['/login', '/api/login', '/api/revalidate', '/api/molit-proxy', '/robots.txt']) {
      expect(isPublicPath(p)).toBe(true)
    }
  })

  it('화면과 데이터 API는 전부 잠겨 있다', () => {
    for (const p of ['/', '/pullback', '/discover', '/realestate', '/history', '/positions',
      '/api/stock-news', '/api/realestate-news', '/api/price-history', '/api/trades', '/api/watchlist',
      '/api/alerts', '/api/kr-extras', '/api/daily-report', '/api/similar', '/dev/preview']) {
      expect(isPublicPath(p), p).toBe(false)
    }
  })

  it('proxy가 /api를 통째로 빼지 않는다 (matcher 문자열)', () => {
    const src = readFileSync(join(__dirname, '..', 'proxy.ts'), 'utf8')
    const matcher = src.slice(src.indexOf('matcher'))
    expect(matcher).not.toMatch(/\(\?!api/)
    expect(matcher).not.toMatch(/\|api\|/)
  })
})

describe('사이트 잠금 — 로그인 뒤 돌아갈 주소', () => {
  it('사이트 안의 경로는 그대로', () => {
    expect(safeNextPath('/pullback?x=1')).toBe('/pullback?x=1')
  })
  it('바깥 사이트나 이상한 값은 첫 화면으로', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '', null, undefined, 'pullback']) {
      expect(safeNextPath(bad as string)).toBe('/')
    }
  })
  it('로그인·API 주소로는 돌려보내지 않는다', () => {
    expect(safeNextPath('/login')).toBe('/')
    expect(safeNextPath('/api/trades')).toBe('/')
  })
})
