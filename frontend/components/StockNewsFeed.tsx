'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatRelativeTime } from '@/lib/calculations'
import { Spinner } from '@/components/Spinner'
import type { NewsArticle } from '@/lib/types'

/**
 * 자동 갱신 주기. 서버는 결과를 캐시하지 않으므로(lib/naverNews.ts — 약관상 저장 금지)
 * 갱신 한 번이 네이버 호출 한 번이다. 화면을 띄워 둔 동안 1시간에 한 번이면 충분하다.
 */
const REFRESH_MS = 3_600_000

/**
 * 화면에 띄워 둔 목록을 들고 있을 수 있는 최대 시간. NAVER API HUB 약관 검색 API 특약
 * 1.4의 '기기 보관: 24시간 또는 새 질의 시까지 중 더 짧은 기간'이다. 보통은 1시간마다
 * 새로 받아 바뀌지만, 갱신이 계속 실패하면 직전 목록을 붙들고 있게 되므로 24시간이
 * 지나면 비운다.
 */
const DEVICE_KEEP_MS = 24 * 3_600_000

// 기사는 전부 네이버 뉴스 검색에서만 받는다(2026-09-09) — 구글 뉴스는 종목명과
// 무관한 기사가 많이 섞여 들어와서 뺐다. 약관 특약 1.1이 "네이버 검색결과임을 표시"하라고
// 하므로 이 표시는 기사가 있든 없든 항상 붙인다.
const SOURCE_LABEL = '네이버 검색결과'

interface FeedState {
  /** 이 결과가 어느 종목의 것인지. 종목이 바뀌면 이전 종목 기사를 잠깐이라도 보여주지 않기 위해 함께 들고 있는다. */
  query: string
  news: NewsArticle[] | null
  failed: boolean
}

// 네이버 뉴스 목록. 종목 카드·490590 화면·부동산 탭이 같이 쓴다. 페이지를 켜 둔 채로도
// 1시간마다 스스로 최신 기사로 바뀐다.
//
// `src`를 주면 그 라우트에서 받는다(부동산 탭의 /api/realestate-news). 안 주면 종목
// 뉴스 라우트에 `query`를 넘긴다.
export function StockNewsFeed({
  query,
  src,
  title = '최신 뉴스',
  className = '',
}: {
  query: string
  src?: string
  title?: string
  className?: string
}) {
  const [state, setState] = useState<FeedState>({ query, news: null, failed: false })
  // 백그라운드 탭에서는 타이머가 밀리므로, 탭으로 돌아왔을 때 얼마나 묵었는지 직접 잰다.
  const fetchedAt = useRef(0)
  const lastOkAt = useRef(0)
  const url = src ?? `/api/stock-news?q=${encodeURIComponent(query)}`

  const load = useCallback(async () => {
    fetchedAt.current = Date.now()
    try {
      // no-store: 브라우저 캐시에도 남기지 않는다(약관 1.3).
      const res = await fetch(url, { cache: 'no-store' })
      // 라우트는 실패해도 JSON({error})을 주므로, 상태 코드를 안 보면 장애가 '기사 0건'으로 보인다.
      if (!res.ok) throw new Error(`news ${res.status}`)
      const data: { news?: NewsArticle[] } = await res.json()
      lastOkAt.current = Date.now()
      setState({ query, news: data.news ?? [], failed: false })
    } catch {
      // 갱신 실패 시 직전 목록을 바로 지우지는 않는다 — 빈 화면보다 조금 묵은 기사가 낫다.
      // 다만 약관 1.4의 기기 보관 한도(24시간)를 넘기면 비운다.
      const expired = Date.now() - lastOkAt.current >= DEVICE_KEEP_MS
      setState((prev) =>
        prev.query === query && !expired
          ? { ...prev, failed: true }
          : { query, news: null, failed: true },
      )
    }
  }, [query, url])

  useEffect(() => {
    // load()의 setState는 await 뒤에 일어나므로 동기 연쇄 렌더가 아니다(규칙이 async 경계를 못 본다).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    const timer = setInterval(load, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - fetchedAt.current >= REFRESH_MS) load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  const fresh = state.query === query
  const news = fresh ? state.news : null
  const failed = fresh && state.failed

  return (
    <div className={className}>
      <p className="mb-2 text-xs font-semibold text-muted-foreground">
        {title}{' '}
        <span className="font-normal text-muted-foreground/70">· {SOURCE_LABEL} · 1시간마다 갱신</span>
      </p>
      {news === null && !failed && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Spinner className="size-3" />
          뉴스 불러오는 중...
        </p>
      )}
      {news === null && failed && <p className="text-xs text-muted-foreground">뉴스를 불러오지 못했습니다.</p>}
      {news !== null && news.length === 0 && (
        <p className="text-xs text-muted-foreground">최근 기사가 없습니다.</p>
      )}
      {news !== null && news.length > 0 && (
        <ul className="space-y-2.5">
          {news.map((article) => (
            <li key={article.url}>
              <a
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-sm leading-snug font-medium break-keep hover:text-primary"
              >
                {article.title}
              </a>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {article.publisher} · {formatRelativeTime(article.publishedAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
