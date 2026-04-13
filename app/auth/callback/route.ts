import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { isSupabaseConfigured } from '@/lib/supabase/config'

function safeNextPath(raw: string | null): string {
  const fallback = '/problems'
  if (!raw || raw.length === 0) return fallback
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback
  return raw
}

/**
 * OAuth callback must attach session cookies to the **redirect response**.
 * Using `cookies()` from `next/headers` in a Route Handler often does not
 * propagate to `NextResponse.redirect`, which breaks GitHub sign-in.
 *
 * @see https://supabase.com/docs/guides/auth/server-side/nextjs
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const oauthError = searchParams.get('error')
  const oauthDesc = searchParams.get('error_description')
  if (oauthError) {
    const msg = oauthDesc ?? oauthError
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(msg)}`)
  }

  const code = searchParams.get('code')
  const next = safeNextPath(searchParams.get('next'))

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=config`)
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=auth`)
  }

  let redirectResponse = NextResponse.redirect(`${origin}${next}`)

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        redirectResponse = NextResponse.redirect(`${origin}${next}`)
        cookiesToSet.forEach(({ name, value, options }) =>
          redirectResponse.cookies.set(name, value, options)
        )
      },
    },
  })

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(error.message)}`
    )
  }

  return redirectResponse
}
