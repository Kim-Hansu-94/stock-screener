'use client'

import { useEffect, useState } from 'react'

const ERROR_TEXT: Record<string, string> = {
  wrong: '비밀번호가 맞지 않습니다.',
  unset: '사이트 비밀번호가 아직 설정되지 않았습니다. Vercel 환경변수 SITE_PASSWORD를 등록한 뒤 다시 배포하세요.',
}

// 주소의 ?error= / ?next=는 화면을 연 뒤에 읽는다 — 서버에서 읽으면 이 페이지가 요청마다
// 새로 그려져야 해서(Cache Components) 굳이 그럴 이유가 없다.
export function LoginForm() {
  const [error, setError] = useState<string | null>(null)
  const [next, setNext] = useState('/')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    // 주소에서 한 번 읽어 오는 것이라 연쇄 렌더가 아니다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(params.get('error'))
    setNext(params.get('next') ?? '/')
  }, [])

  return (
    <form method="post" action="/api/login" className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="site-password" className="text-sm font-medium text-foreground">
        비밀번호
      </label>
      <input
        id="site-password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
        className="rounded-lg border border-input bg-card px-3 py-2.5 text-base text-foreground outline-none focus:border-primary"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {ERROR_TEXT[error] ?? '로그인하지 못했습니다.'}
        </p>
      )}
      <button
        type="submit"
        className="rounded-lg bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
      >
        들어가기
      </button>
    </form>
  )
}
