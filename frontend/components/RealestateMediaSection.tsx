import { StockNewsFeed } from '@/components/StockNewsFeed'
import type { RealestateMediaRow } from '@/lib/types'

interface RealestateMediaSectionProps {
  media: RealestateMediaRow[]
}

/** 부동산 탭 홈 상단 — 관련 기사·유튜브 링크.
 *
 * **기사는 DB가 아니라 화면을 열 때마다 네이버에서 바로 받는다**(`/api/realestate-news`).
 * NAVER API HUB 약관 검색 API 특약 1.3이 검색 결과의 저장을 금지해서다(2026-12-16 변경,
 * 예전엔 파이프라인이 4시간마다 DB에 저장했다). 그래서 `media`에는 영상만 들어온다 —
 * 혹시 옛 기사 행이 남아 있어도 여기서 한 번 더 걸러 화면에 띄우지 않는다.
 * 기사 칸은 항상 그린다(받아 보기 전엔 있는지 모른다). */
export function RealestateMediaSection({ media }: RealestateMediaSectionProps) {
  const videos = media.filter((m) => m.media_type === 'video').slice(0, 6)

  return (
    <section className="rounded-xl bg-card p-5 shadow-[0_1px_2px_rgba(25,31,40,0.04),0_4px_16px_rgba(25,31,40,0.04)]">
      <h2 className="mb-4 text-base font-bold text-foreground">요즘 부동산 이슈</h2>
      <div className={`grid gap-5 ${videos.length > 0 ? 'md:grid-cols-2' : ''}`}>
        {/* 약관 1.2 "독립적으로 노출" — 검색 결과는 자기 칸에만 두고 영상과 섞지 않는다. */}
        <StockNewsFeed query="부동산" src="/api/realestate-news" title="관련 기사" />

        {videos.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-semibold text-muted-foreground">관련 영상</h3>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-2">
              {videos.map((item) => (
                <li key={item.url}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="group block">
                    {item.thumbnail_url && (
                      // eslint-disable-next-line @next/next/no-img-element -- 외부(유튜브) 썸네일이라 next/image 도메인 등록 없이 그대로 표시
                      <img
                        src={item.thumbnail_url}
                        alt=""
                        className="aspect-video w-full rounded-md object-cover"
                      />
                    )}
                    <p className="mt-1 line-clamp-2 text-xs text-foreground group-hover:text-primary">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{item.source}</p>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
