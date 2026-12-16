import type { Metadata } from 'next'
import { LoginForm } from './LoginForm'

export const metadata: Metadata = { title: '로그인 · 김한수의 보물지도' }

// 사이트 잠금 입구. 왜 잠그는지는 lib/siteAuth.ts 머리말.
export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-4 px-4 py-16">
      <div>
        <h1 className="text-lg font-bold text-foreground">비밀번호를 입력하세요</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          개인용 사이트입니다. 시세 데이터는 제공처 약관상 본인만 볼 수 있어서 잠가 두었습니다.
        </p>
      </div>
      <LoginForm />
    </main>
  )
}
