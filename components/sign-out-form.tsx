'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export function SignOutForm() {
  const router = useRouter()
  return (
    <button
      type="button"
      className="text-[13px] text-[var(--lc-text-muted)] underline-offset-2 transition-colors hover:text-[var(--lc-text)] hover:underline"
      onClick={async () => {
        const supabase = createClient()
        await supabase.auth.signOut()
        router.push('/')
        router.refresh()
      }}
    >
      Sign out
    </button>
  )
}
