'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

const supabaseConfigured =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim())

export default function LoginPage() {
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  return (
    <div className="mx-auto max-w-md space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          AgentPrep uses Supabase Auth with GitHub OAuth only. Configure the provider in the Supabase
          dashboard, then sign in here.
        </p>
      </div>
      {!supabaseConfigured && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
          Set <code className="text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
          <code className="text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code className="text-xs">.env.local</code>{' '}
          before OAuth will work.
        </p>
      )}
      {err && (
        <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          {err}
        </p>
      )}
      <button
        type="button"
        disabled={loading || !supabaseConfigured}
        className="w-full rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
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
