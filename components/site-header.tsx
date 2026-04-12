import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { SignOutForm } from '@/components/sign-out-form'

export async function SiteHeader() {
  const supabase = await tryCreateClient()
  const user = supabase ? (await supabase.auth.getUser()).data.user : null

  return (
    <header className="border-b border-[var(--border)] bg-[var(--card)]">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Link href="/" className="text-lg font-semibold tracking-tight text-[var(--fg)]">
          AgentPrep
        </Link>
        <nav className="flex flex-wrap items-center gap-6 text-sm text-[var(--muted)]">
          <Link href="/problems" className="hover:text-[var(--fg)]">
            Problems
          </Link>
          {user ? (
            <>
              <Link href="/profile" className="hover:text-[var(--fg)]">
                Profile
              </Link>
              <span className="hidden text-xs sm:inline">{user.email}</span>
              <SignOutForm />
            </>
          ) : (
            <Link href="/login" className="hover:text-[var(--fg)]">
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}
