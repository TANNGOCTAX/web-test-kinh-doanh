/** @type {import('next').NextConfig} */
const nextConfig = {
  // CSDL giả lưu ở .thu-db.json thay Supabase (lib/cheDoThuDb.js). Nối Supabase thật: xoá NEXT_PUBLIC_CHE_DO_THU trong .env.local.
  ...(process.env.NEXT_PUBLIC_CHE_DO_THU === '1' ? { turbopack: { resolveAlias: { '@supabase/supabase-js': './lib/cheDoThuDb.js' } } } : {}),
  distDir: process.env.NEXT_DIST_DIR || '.next',
}
export default nextConfig
