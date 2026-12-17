import { createBrowserClient } from '@supabase/ssr'
import { CHE_DO_THU } from '@/lib/cheDoThu'

// Chế độ thử: trình duyệt giả có phiên đăng nhập, không gọi Supabase.
async function nguoiThu() {
  try { const r = await fetch('/api/dang-nhap'); if (!r.ok) return null; const { me } = await r.json(); return { id: me.id, email: me.user } } catch { return null }
}

function giaClient() {
  const phien = { access_token: 'thu', user: { id: 'thu-admin', email: 'thu@localhost' } }
  return {
    auth: {
      getSession: async () => { const u = await nguoiThu(); return { data: { session: u ? { ...phien, user: u } : null } } },
      getUser: async () => ({ data: { user: await nguoiThu() } }),
      signOut: async () => { await fetch('/api/dang-nhap', { method: 'DELETE' }); return {} },
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' } }), listFactors: async () => ({ data: { all: [], totp: [] } }) },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  }
}

export function createClient() {
  if (CHE_DO_THU) return giaClient()
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
}
