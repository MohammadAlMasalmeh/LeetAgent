'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export function SignOutForm() {
  const router = useRouter()
  return (
    <button
      type="button"
      className="text-sm text-[var(--muted)] hover:text-[var(--fg)]"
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
