'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const supabaseConfigured =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim())

function urlErrorMessage(code: string | null): string | null {
  if (!code) return null
  if (code === 'config') {
    return 'Server is missing Supabase environment variables. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
  }
  if (code === 'auth') {
    return 'Sign-in was cancelled or the authorization code was missing. Try again.'
  }
  try {
    return decodeURIComponent(code)
  } catch {
    return code
  }
}

function LoginInner() {
  const searchParams = useSearchParams()
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const q = searchParams.get('error')
    const fromUrl = urlErrorMessage(q)
    if (fromUrl) setErr(fromUrl)
  }, [searchParams])

  return (
    <div className="mx-auto max-w-[420px] space-y-8">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-[var(--lc-text)]">Account</h1>
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--lc-text-muted)]">
          AgentPrep uses Supabase Auth with GitHub OAuth only. Configure the provider in the Supabase
          dashboard, then sign in here.
        </p>
      </div>
      {!supabaseConfigured && (
        <div className="border border-[var(--lc-border)] bg-[var(--lc-surface)] px-4 py-3 text-[13px] text-[var(--lc-text-secondary)]">
          Set <code className="text-[12px] text-[var(--lc-brand)]">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
          <code className="text-[12px] text-[var(--lc-brand)]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{' '}
          <code className="text-[12px] text-[var(--lc-text)]">.env.local</code> before OAuth will work.
        </div>
      )}
      {err && (
        <div className="border border-[var(--lc-danger)]/50 bg-[var(--lc-danger)]/10 px-4 py-3 text-[13px] text-[#fca5a5]">
          {err}
        </div>
      )}
      <button
        type="button"
        disabled={loading || !supabaseConfigured}
        className="lc-btn-primary w-full"
        onClick={async () => {
          setErr(null)
          setLoading(true)
          try {
            const supabase = createClient()
            const origin = window.location.origin
            const { error } = await supabase.auth.signInWithOAuth({
              provider: 'github',
              options: { redirectTo: `${origin}/auth/callback?next=/problems` },
            })
            if (error) setErr(error.message)
          } catch (e) {
            setErr(e instanceof Error ? e.message : 'Sign-in failed')
          } finally {
            setLoading(false)
          }
        }}
      >
        {loading ? 'Redirecting…' : 'Continue with GitHub'}
      </button>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[420px] py-12 text-[13px] text-[var(--lc-text-muted)]">Loading…</div>}>
      <LoginInner />
    </Suspense>
  )
}
