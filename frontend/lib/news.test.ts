import { describe, expect, it } from 'vitest'
import { parseNaverItems, publisherFromUrl, stripMarkup, toIsoDate } from './news'

describe('stripMarkup', () => {
  it('네이버 제목의 강조 태그와 엔티티를 걷어낸다', () => {
    expect(stripMarkup('<b>SK하이닉스</b>, &quot;HBM4&quot; 양산 &amp; 공급'))
      .toBe('SK하이닉스, "HBM4" 양산 & 공급')
  })
})

describe('publisherFromUrl', () => {
  it('서브도메인이 붙어도 매체 이름을 찾는다', () => {
    expect(publisherFromUrl('https://news.mt.co.kr/mtview.php?no=1')).toBe('머니투데이')
    expect(publisherFromUrl('https://biz.chosun.com/article/1')).toBe('조선비즈')
  })

  it('모르는 매체는 도메인을 그대로 쓴다', () => {
    expect(publisherFromUrl('https://www.example.co.kr/a')).toBe('example.co.kr')
  })

  it('링크가 깨져도 터지지 않는다', () => {
    expect(publisherFromUrl('not-a-url')).toBe('뉴스')
  })
})

describe('toIsoDate', () => {
  it('네이버의 RFC 1123 형식을 ISO로 바꾼다', () => {
    expect(toIsoDate('Tue, 19 Aug 2026 14:30:00 +0900')).toBe('2026-08-19T05:30:00.000Z')
  })

  it('날짜가 없거나 이상하면 현재 시각으로 대체한다(빈 문자열이 화면에 뜨지 않게)', () => {
    expect(() => new Date(toIsoDate('쓰레기값')).toISOString()).not.toThrow()
  })
})

describe('parseNaverItems', () => {
  it('**링크는 원문 기사로 간다** — 약관 검색 API 특약 1.2(원본으로 이동할 수 있는 링크)', () => {
    const [item] = parseNaverItems([
      {
        title: '<b>SK하이닉스</b> 실적 발표',
        link: 'https://n.news.naver.com/article/001/123',
        originallink: 'https://www.yna.co.kr/view/123',
        pubDate: 'Tue, 19 Aug 2026 14:30:00 +0900',
      },
    ])
    expect(item.title).toBe('SK하이닉스 실적 발표')
    expect(item.url).toBe('https://www.yna.co.kr/view/123')
    expect(item.publisher).toBe('연합뉴스')
  })

  it('원문 주소가 비어 온 기사만 네이버 뉴스 링크로 대신한다', () => {
    const [item] = parseNaverItems([
      { title: '원문 없음', link: 'https://n.news.naver.com/article/001/9', originallink: '' },
    ])
    expect(item.url).toBe('https://n.news.naver.com/article/001/9')
    expect(item.publisher).toBe('네이버뉴스')
  })

  it('받은 순서를 그대로 지킨다 — 약관 1.2(순위를 수정할 수 없음)', () => {
    const items = ['c', 'a', 'b'].map((t) => ({ title: t, originallink: `https://x.com/${t}` }))
    expect(parseNaverItems(items).map((i) => i.title)).toEqual(['c', 'a', 'b'])
  })

  it('제목이나 링크가 빈 항목은 버린다', () => {
    expect(parseNaverItems([{ title: '제목만 있음' }, { link: 'https://a.com' }])).toEqual([])
  })
})

