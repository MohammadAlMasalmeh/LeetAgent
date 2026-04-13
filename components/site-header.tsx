import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { SignOutForm } from '@/components/sign-out-form'

export async function SiteHeader() {
  const supabase = await tryCreateClient()
  const user = supabase ? (await supabase.auth.getUser()).data.user : null

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)]">
      <div className="mx-auto flex h-[52px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-baseline gap-0.5 text-[17px] font-semibold tracking-tight text-[var(--lc-text)] no-underline"
        >
          <span className="text-[var(--lc-brand)]">Agent</span>
          <span>Prep</span>
        </Link>
        <nav className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-0">
          <div className="flex items-center gap-5 text-[13px] sm:gap-6">
            <Link
              href="/problems"
              className="text-[var(--lc-text-secondary)] no-underline transition-colors hover:text-[var(--lc-text)]"
            >
              Problems
            </Link>
            {user ? (
              <>
                <Link
                  href="/profile"
                  className="text-[var(--lc-text-secondary)] no-underline transition-colors hover:text-[var(--lc-text)]"
                >
                  Profile
                </Link>
                <span className="hidden max-w-[160px] truncate text-[12px] text-[var(--lc-text-muted)] lg:inline">
                  {user.email}
                </span>
                <SignOutForm />
              </>
            ) : (
              <Link
                href="/login"
                className="rounded px-3 py-1.5 text-[13px] font-medium text-[var(--lc-text)] no-underline ring-1 ring-[var(--lc-border)] transition-colors hover:bg-[var(--lc-elevated)]"
              >
                Sign in
              </Link>
            )}
          </div>
        </nav>
      </div>
    </header>
  )
}
