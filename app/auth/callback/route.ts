import { NextResponse } from 'next/server'
import { tryCreateClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? '/problems'
  if (code) {
    const supabase = await tryCreateClient()
    if (!supabase) {
      return NextResponse.redirect(`${origin}/login?error=config`)
    }
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`)
    }
  }
  return NextResponse.redirect(`${origin}/login?error=auth`)
}
