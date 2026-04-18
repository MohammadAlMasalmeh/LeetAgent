import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { SignOutForm } from '@/components/sign-out-form'

export async function SiteHeader() {
  const supabase = await tryCreateClient()
  const user = supabase ? (await supabase.auth.getUser()).data.user : null

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)]/85 backdrop-blur-md supports-[backdrop-filter]:bg-[var(--lc-nav)]/70">
      <div className="mx-auto flex h-[56px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="group flex shrink-0 items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--lc-text)] no-underline"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-[var(--lc-brand)] to-[#e07a00] text-[13px] font-bold text-[#1a1208] shadow-[0_1px_0_rgba(255,255,255,0.2)_inset,0_2px_8px_rgba(255,161,22,0.25)] transition-transform group-hover:scale-105">
              L
            </span>
            <span className="flex items-baseline gap-0.5">
              <span>Leet</span>
              <span className="text-[var(--lc-brand)]">Agent</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 text-[13px] sm:flex">
            <Link
              href="/problems"
              className="rounded-md px-3 py-1.5 text-[var(--lc-text-secondary)] no-underline transition-colors hover:bg-[var(--lc-elevated)] hover:text-[var(--lc-text)]"
            >
              Problems
            </Link>
            {user ? (
              <Link
                href="/profile"
                className="rounded-md px-3 py-1.5 text-[var(--lc-text-secondary)] no-underline transition-colors hover:bg-[var(--lc-elevated)] hover:text-[var(--lc-text)]"
              >
                Profile
              </Link>
            ) : null}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-[13px]">
          <Link
            href="/problems"
            className="rounded-md px-3 py-1.5 text-[var(--lc-text-secondary)] no-underline transition-colors hover:bg-[var(--lc-elevated)] hover:text-[var(--lc-text)] sm:hidden"
          >
            Problems
          </Link>
          {user ? (
            <>
              <span className="hidden max-w-[180px] truncate text-[12px] text-[var(--lc-text-muted)] lg:inline">
                {user.email}
              </span>
              <SignOutForm />
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-md border border-[var(--lc-border)] bg-[var(--lc-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--lc-text)] no-underline transition-colors hover:border-[var(--lc-text-muted)] hover:bg-[var(--lc-elevated)]"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
