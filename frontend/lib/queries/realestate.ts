// 부동산 동향 탭(app/realestate/page.tsx, 구 홈 — 2026-09-15에 490590 매수체크에게 루트를 내줌) 쿼리.
import { cacheLife, cacheTag } from 'next/cache'
import { createServerSupabaseClient } from '../supabase'
import { SCREENER_CACHE_TAG } from './shared'
import type { RealestateMediaRow, RealestateMonthlyRow } from '../types'

// 한 줄 리터럴로 둔다 — 문자열을 런타임에 이어붙이면(`+`) supabase-js가 select()의
// 컬럼 목록에서 반환 타입을 추론하지 못해 GenericStringError로 무너진다.
const COLUMNS =
  'region_code, region_name, month, area_band, deal_count, price_avg, price_median, price_per_area_avg, jeonse_count, deposit_avg, deposit_median, monthly_rent_count, jeonse_ratio, gap_avg'
const PAGE = 1000

// 수도권 최대 77개 시군구 × 최대 36개월 × 5개 구간(ALL+4)이라 이론상 13,860행까지
// 갈 수 있다. PostgREST가 max_rows=1000에서 자르므로 페이지네이션한다(shared.ts의
// fetchPriceRowsPaged와 같은 이유). 지역·기간별로 나눠 읽지 않고 통째로 한 번에
// 캐싱하는 이유는 개요(지역 목록)와 상세(지역별 전 구간) 둘 다 같은 원본에서
// 파생되는 뷰라서, 화면이 바뀔 때마다 다시 쿼리하지 않고 여기서 한 번만 받아
// lib/realestateTrend.ts의 순수 함수로 나눠 쓰기 위해서다.
export async function getRealestateMonthly(): Promise<RealestateMonthlyRow[]> {
  'use cache'
  cacheLife('hours')
  cacheTag(SCREENER_CACHE_TAG)
  const supabase = createServerSupabaseClient()

  const rows: RealestateMonthlyRow[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('realestate_monthly')
      .select(COLUMNS)
      .order('region_code', { ascending: true })
      .order('month', { ascending: true })
      // area_band까지 넣어야 정렬 키가 PK와 같아져 순서가 유일하게 정해진다.
      // (region_code, month)만으로 정렬하면 같은 달의 구간 행 5개가 동순위라
      // 페이지마다 그 안의 순서가 달라질 수 있고, 그러면 페이지 경계에 걸친 행이
      // 조용히 빠지거나 두 번 들어온다.
      .order('area_band', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) return rows
    rows.push(...((data ?? []) as RealestateMonthlyRow[]))
    if (!data || data.length < PAGE) break
  }
  return rows
}

const MEDIA_COLUMNS = 'media_type, title, url, source, thumbnail_url, published_at'
// 100건이면 뉴스 20 + 유튜브 12(realestate_media_main.py 상한)를 넉넉히 담는다 —
// 페이지네이션할 만큼 커질 이유가 없다.
const MEDIA_LIMIT = 100

/** 부동산 뉴스·유튜브 링크(홈 상단). 매일 갱신되므로 다른 부동산 데이터(hours)보다
 * 짧게 캐싱한다 — 어제 뉴스가 한 시간 넘게 남아 있으면 "업데이트 안 됨"으로 보인다. */
export async function getRealestateMedia(): Promise<RealestateMediaRow[]> {
  'use cache'
  cacheLife('minutes')
  cacheTag(SCREENER_CACHE_TAG)
  const supabase = createServerSupabaseClient()

  const { data, error } = await supabase
    .from('realestate_media')
    .select(MEDIA_COLUMNS)
    // 영상만 읽는다. 기사는 네이버 약관(검색 결과 저장 금지) 때문에 DB에 두지 않고
    // 화면이 /api/realestate-news로 바로 받는다 — 옛 기사 행이 남아 있어도 읽지 않는다.
    .eq('media_type', 'video')
    .order('published_at', { ascending: false })
    .limit(MEDIA_LIMIT)
  if (error) return []
  return (data ?? []) as RealestateMediaRow[]
}
