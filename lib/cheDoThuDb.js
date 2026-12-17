// CHẾ ĐỘ THỬ (chỉ có ở bản tách D:\SOATXET-APP, KHÔNG có trong app gốc): thay @supabase/supabase-js bằng một
// "cơ sở dữ liệu giả" lưu ở file .thu-db.json trên máy, để các màn cần Supabase (Phòng Kinh doanh, công ty, công nợ…)
// chạy được khi thử. Chỉ dùng khi NEXT_PUBLIC_CHE_DO_THU=1 (next.config.mjs đổi đường dẫn thư viện). Xoá .thu-db.json = về dữ liệu mẫu.
const gb = n => (typeof process !== 'undefined' && process.getBuiltinModule ? process.getBuiltinModule(n) : null)
const fs = gb('node:fs')
const path = gb('node:path')
const crypto = gb('node:crypto')
import MAC_DINH from './cheDoThuMacDinh.json'

const FILE = path ? path.join(process.cwd(), '.thu-db.json') : ''
const uuid = () => (crypto ? crypto.randomUUID() : globalThis.crypto.randomUUID())
const now = () => new Date().toISOString()

function duLieuMau() {
  const t = now()
  return {
    rooms: [
      { id: 'thu-p1', name: 'Phòng Kế toán 1', type: 'accounting', room_type: 'office', created_at: t },
      { id: 'thu-p2', name: 'Phòng Kinh doanh', type: 'kinhdoanh', room_type: 'office', created_at: t },
    ],
    roles: [
      { id: 'admin', label: 'Quản trị', is_system: true }, { id: 'leader', label: 'Trưởng phòng', is_system: false },
      { id: 'staff', label: 'Nhân viên', is_system: false }, { id: 'collab', label: 'Cộng tác viên', is_system: false },
      { id: 'sales', label: 'Kinh doanh', is_system: false }, { id: 'sales_leader', label: 'Trưởng phòng Kinh doanh', is_system: false },
    ],
    permissions: [{"key": "manage_staff", "label": "Quản lý nhân viên (thêm/sửa/đặt lại mật khẩu)", "group_name": "Quản trị"}, {"key": "manage_clients", "label": "Quản lý khách hàng", "group_name": "Quản trị"}, {"key": "manage_rooms", "label": "Quản lý phòng ban", "group_name": "Quản trị"}, {"key": "manage_checklist_template", "label": "Quản lý checklist mẫu", "group_name": "Quản trị"}, {"key": "manage_roles", "label": "Quản lý vai trò & phân quyền", "group_name": "Quản trị"}, {"key": "manage_database", "label": "Cài đặt Database", "group_name": "Quản trị"}, {"key": "reveal_credentials", "label": "Xem mật khẩu tài khoản của khách (thuế, hóa đơn, CKS, ngân hàng, BHXH…)", "group_name": "Quản trị"}, {"key": "view_all_debt", "label": "Xem công nợ toàn công ty", "group_name": "Báo cáo"}, {"key": "view_kpi_report", "label": "Xem báo cáo KPI", "group_name": "Báo cáo"}, {"key": "view_all_rooms", "label": "Xem & quản lý tất cả phòng nghiệp vụ", "group_name": "Phòng nghiệp vụ"}, {"key": "view_sales", "label": "Xem Phòng Kinh doanh, tiếp nhận khách, lập báo giá của mình", "group_name": "Phòng Kinh doanh"}, {"key": "manage_sales_all", "label": "Sửa mọi khách & báo giá, gán người phụ trách, sửa danh mục kênh", "group_name": "Phòng Kinh doanh"}, {"key": "approve_sales_quote", "label": "Duyệt báo giá đề xuất mức phí khác biểu phí (Giám đốc)", "group_name": "Phòng Kinh doanh"}, {"key": "view_tax_filings", "label": "Xem tờ khai, thông báo, lịch hạn nộp của công ty mình phụ trách", "group_name": "Phân hệ Tờ khai"}, {"key": "manage_tax_account", "label": "Nhập / cập nhật tài khoản cổng thuế của công ty", "group_name": "Phân hệ Tờ khai"}, {"key": "sync_tax_filings", "label": "Chạy đồng bộ tờ khai từ cổng thuế", "group_name": "Phân hệ Tờ khai"}, {"key": "bulk_download_tax", "label": "Tải tờ khai hàng loạt nhiều công ty", "group_name": "Phân hệ Tờ khai"}, {"key": "manage_tax_catalog", "label": "Cấu hình danh mục tờ khai, kỳ khai, ngày lễ", "group_name": "Phân hệ Tờ khai"}, {"key": "uncheck_task", "label": "Bỏ tick việc đã hoàn thành trong Checklist (chỉ công ty trong phạm vi của mình)", "group_name": "Checklist công việc"}, {"key": "review_checklist", "label": "Đóng dấu \"TP đã kiểm tra\" cho Checklist (chỉ phòng mình làm trưởng)", "group_name": "Checklist công việc"}, {"key": "xem_phi_de_xuat", "label": "Xem phí đang thu và phí đề xuất theo biểu phí ở màn Tăng trưởng & phí", "group_name": "Soát xét báo cáo"}, {"key": "cong_no_dac_thu", "label": "Đặt công nợ đặc thù cho công ty (thu phí không VAT, gia hạn thu)", "group_name": "Công nợ"}],
    role_permissions: [
      { role_id: 'sales', permission_key: 'view_sales' }, { role_id: 'sales_leader', permission_key: 'view_sales' },
      { role_id: 'sales_leader', permission_key: 'manage_sales_all' },
    ],
    staff: [
      { id: 'thu-admin', full_name: 'Người dùng thử (Quản trị)', email: 'thu@localhost', phone: '', role: 'admin', room_id: 'thu-p1', is_active: true, created_at: t },
      { id: 'thu-kt1', full_name: 'Nguyễn Kế Toán', email: 'kt1@localhost', phone: '', role: 'staff', room_id: 'thu-p1', is_active: true, created_at: t },
      { id: 'thu-kd1', full_name: 'Chuyên viên 1', email: 'kd1@localhost', phone: '', role: 'sales', room_id: 'thu-p2', is_active: true, created_at: t },
      { id: 'thu-kd2', full_name: 'Lê Trưởng Phòng KD', email: 'kd2@localhost', phone: '', role: 'sales_leader', room_id: 'thu-p2', is_active: false, created_at: t },
      { id: 'thu-kd3', full_name: 'Chuyên viên 2', email: 'kd3@localhost', phone: '', role: 'sales', room_id: 'thu-p2', is_active: true, created_at: t },
    ],
    clients: [
      ['thu-1', 'Công ty Mẫu (dữ liệu thử)', 'KH001', '0109999982', 'monthly', 3200000],
      ['thu-2', 'Công ty CP Hoàng Gia', 'KH002', '0309876543', 'monthly', 2500000],
      ['thu-3', 'Công ty TNHH Sao Việt', 'KH003', '0314455667', 'quarterly', 1800000],
      ['thu-4', 'HKD Nguyễn Văn An', 'KH004', '8123456789', 'quarterly', 800000],
    ].map(([id, name, code, mst, rt, fee]) => ({
      id, name, client_code: code, tax_code: mst, report_type: rt, monthly_fee: fee, assigned_to: 'thu-kt1', room_id: 'thu-p1',
      status: 'active', is_active: true, address: 'TP. Hồ Chí Minh', contract_start: '2025-01-01', created_at: t,
    })),
    sales_channels: ['Facebook', 'Zalo OA', 'Zalo cá nhân', 'Website', 'Email', 'TikTok', 'Google', 'Hotline', 'Giới thiệu', 'Khách cũ', 'Khác']
      .map((name, i) => ({ id: uuid(), name, sort_order: name === 'Khác' ? 99 : i + 1, is_active: true })),
    sales_bonus_settings: [{ id: 1, nguong_thu_viec: 30000000, nguong_chinh_thuc: 35000000, ty_le: 10 }],
    tax_filing_types: [
      ['01/GTGT', 'Tờ khai thuế giá trị gia tăng (khấu trừ)', 'GTGT', 'quarter', 10], ['05/KK-TNCN', 'Tờ khai khấu trừ thuế thu nhập cá nhân', 'TNCN', 'quarter', 20],
      ['03/TNDN', 'Quyết toán thuế thu nhập doanh nghiệp', 'TNDN', 'settlement', 30], ['05/QTT-TNCN', 'Quyết toán thuế thu nhập cá nhân', 'TNCN', 'settlement', 40],
      ['BCTC', 'Báo cáo tài chính năm', 'BCTC', 'settlement', 50], ['04/SS-HĐĐT', 'Thông báo hóa đơn điện tử đã lập sai', 'HDDT', 'per_event', 60],
    ].map(([code, name, tax_kind, period_kind, sort_order]) => ({ id: uuid(), code, name, tax_kind, period_kind, sort_order, is_active: true })),
    tax_holidays: ['2026-01-01', '2026-04-30', '2026-05-01', '2026-09-02', '2027-01-01', '2027-04-30', '2027-05-01', '2027-09-02']
      .map(day => ({ id: uuid(), day, note: 'Ngày lễ' })),
  }
}

const G = globalThis
function db() {
  if (!G.__thuDb) {
    try { if (!fs) throw 0; G.__thuDb = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (!G.__thuDb.permissions?.length) G.__thuDb.permissions = duLieuMau().permissions; { const m = duLieuMau(); G.__thuDb.staff = G.__thuDb.staff || []; for (const s of m.staff) { const i = G.__thuDb.staff.findIndex(x => x.id === s.id); if (i < 0) G.__thuDb.staff.push(s); else G.__thuDb.staff[i] = { ...G.__thuDb.staff[i], full_name: s.full_name, is_active: s.is_active, role: s.role } } } } catch { G.__thuDb = duLieuMau(); luu() }
  }
  return G.__thuDb
}
let hen = null
function luu() {
  clearTimeout(hen)
  hen = setTimeout(() => { try { if (fs) fs.writeFileSync(FILE, JSON.stringify(G.__thuDb)) } catch {} }, 150)
}

function macDinh(table, row) {
  const d = MAC_DINH[table] || {}
  for (const [c, v] of Object.entries(d)) {
    if (row[c] !== undefined) continue
    if (/gen_random_uuid/.test(v)) row[c] = uuid()
    else if (/^(now|current_timestamp)/i.test(v)) row[c] = now()
    else if (/^current_date/i.test(v)) row[c] = now().slice(0, 10)
    else if (v === 'true') row[c] = true
    else if (v === 'false') row[c] = false
    else if (v === 'null') row[c] = null
    else if (/^'.*'$/.test(v)) row[c] = v.slice(1, -1)
    else if (!isNaN(Number(v))) row[c] = Number(v)
  }
  if (row.id === undefined && !['role_permissions', 'sales_bonus_settings', 'sales_staff_bonus'].includes(table) && !('staff_id' in row && table === 'sales_staff_bonus')) {
    if (!(MAC_DINH[table] && !('id' in MAC_DINH[table]))) row.id = uuid()
  }
  return row
}

// Khoá duy nhất cần giữ (để app báo "đã có" đúng chỗ)
const DUY_NHAT = {
  sales_quotes: [['quote_date', 'seq']], sales_channels: [['name']], role_permissions: [['role_id', 'permission_key']],
  roles: [['id']], permissions: [['key']], rooms: [['id']], staff: [['id']], clients: [['id']],
}

const so = (a, b) => {
  if (a === b) return 0
  if (a == null) return -1
  if (b == null) return 1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a) < String(b) ? -1 : 1
}
const eq = (a, b) => a === b || (a != null && b != null && String(a) === String(b))

function boLoc(op, col, val) {
  return r => {
    const v = r[col]
    switch (op) {
      case 'eq': return eq(v, val)
      case 'neq': return !eq(v, val)
      case 'gt': return v != null && so(v, val) > 0
      case 'gte': return v != null && so(v, val) >= 0
      case 'lt': return v != null && so(v, val) < 0
      case 'lte': return v != null && so(v, val) <= 0
      case 'is': return val === null ? v == null : v === val
      case 'in': return (Array.isArray(val) ? val : String(val).replace(/^\(|\)$/g, '').split(',')).some(x => eq(v, x))
      case 'like': return new RegExp('^' + String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$').test(String(v ?? ''))
      case 'ilike': return new RegExp('^' + String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$', 'i').test(String(v ?? ''))
      case 'contains': return Array.isArray(v) && (val || []).every(x => v.includes(x))
      default: return true
    }
  }
}
function loc3(s) { // 'source.is.null,source.eq.ketoan'
  return s.split(',').map(p => {
    const [col, op, ...rest] = p.split('.')
    let val = rest.join('.')
    if (val === 'null') val = null
    else if (val === 'true') val = true
    else if (val === 'false') val = false
    return boLoc(op, col, val)
  })
}

function tachCot(s) { // tách các phần tử cấp trên cùng của chuỗi select
  const out = []; let d = 0; let cur = ''
  for (const ch of s) {
    if (ch === '(') d++
    if (ch === ')') d--
    if (ch === ',' && d === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}
function nhung(rows, cols, table) {
  if (!cols || cols === '*' ) return rows
  const parts = tachCot(cols)
  const emb = parts.filter(p => p.includes('('))
  if (!emb.length) return rows
  return rows.map(r => {
    const o = { ...r }
    for (const e of emb) {
      const m = e.match(/^(?:(\w+):)?(\w+)(?:!\w+)?\((.*)\)$/s)
      if (!m) continue
      const [, alias, rel, inner] = m
      let bang, fk
      if (alias) { bang = (rel === 'staff' || /staff|changed_by|added_by|created_by|done_by/.test(rel)) ? 'staff' : rel; fk = rel; if (db()[rel] === undefined) bang = 'staff' }
      else { bang = rel; fk = rel.replace(/s$/, '') + '_id' }
      const bangRel = (alias ? 'staff' : rel)
      const kho = db()[bangRel] || []
      let con = kho.find(x => eq(x.id, r[fk]))
      if (con && inner.trim() !== '*') con = nhung([con], inner, bangRel)[0]
      o[alias || rel] = con || null
    }
    return o
  })
}

class QB {
  constructor(table) { this.t = table; this.act = 'select'; this.fl = []; this.ord = []; this.lim = null; this.rg = null; this.one = null; this.cols = '*'; this.body = null; this.sel = false; this.opt = {} }
  select(c = '*', opt = {}) { if (this.act === 'select') this.cols = c; else { this.sel = true; this.cols = c } this.opt = opt; return this }
  insert(b, opt) { this.act = 'insert'; this.body = b; this.o2 = opt; return this }
  upsert(b, opt) { this.act = 'upsert'; this.body = b; this.o2 = opt || {}; return this }
  update(b) { this.act = 'update'; this.body = b; return this }
  delete() { this.act = 'delete'; return this }
  eq(c, v) { this.fl.push(boLoc('eq', c, v)); return this }
  neq(c, v) { this.fl.push(boLoc('neq', c, v)); return this }
  gt(c, v) { this.fl.push(boLoc('gt', c, v)); return this }
  gte(c, v) { this.fl.push(boLoc('gte', c, v)); return this }
  lt(c, v) { this.fl.push(boLoc('lt', c, v)); return this }
  lte(c, v) { this.fl.push(boLoc('lte', c, v)); return this }
  in(c, v) { this.fl.push(boLoc('in', c, v)); return this }
  is(c, v) { this.fl.push(boLoc('is', c, v)); return this }
  like(c, v) { this.fl.push(boLoc('like', c, v)); return this }
  ilike(c, v) { this.fl.push(boLoc('ilike', c, v)); return this }
  contains(c, v) { this.fl.push(boLoc('contains', c, v)); return this }
  match(o) { for (const [c, v] of Object.entries(o || {})) this.fl.push(boLoc('eq', c, v)); return this }
  not(c, op, v) { const f = boLoc(op, c, op === 'in' ? v : v); this.fl.push(r => !f(r)); return this }
  or(s) { const fs_ = loc3(s); this.fl.push(r => fs_.some(f => f(r))); return this }
  filter(c, op, v) { this.fl.push(boLoc(op, c, v)); return this }
  order(c, o = {}) { this.ord.push([c, o.ascending === false ? -1 : 1, o.nullsFirst]); return this }
  limit(n) { this.lim = n; return this }
  range(a, b) { this.rg = [a, b]; return this }
  single() { this.one = 'single'; return this }
  maybeSingle() { this.one = 'maybe'; return this }
  abortSignal() { return this }
  then(res, rej) { return Promise.resolve().then(() => this.chay()).then(res, rej) }
  catch(f) { return this.then(undefined, f) }

  loi(message, code) { return { data: null, error: { message, code: code || null }, count: null, status: 400 } }

  chay() {
    const D = db()
    if (!D[this.t]) D[this.t] = []
    const kho = D[this.t]
    const khop = r => this.fl.every(f => f(r))
    let rows
    if (this.act === 'insert' || this.act === 'upsert') {
      const ds = (Array.isArray(this.body) ? this.body : [this.body]).map(x => macDinh(this.t, { ...x }))
      const kq = []
      for (const d of ds) {
        const kh = DUY_NHAT[this.t] || []
        const cot = this.act === 'upsert' && this.o2?.onConflict ? this.o2.onConflict.split(',').map(s => s.trim()) : null
        const trung = cot ? kho.find(r => cot.every(c => eq(r[c], d[c])))
          : (this.act === 'upsert' ? kho.find(r => kh.some(k => k.every(c => eq(r[c], d[c])))) : null)
        if (trung) {
          if (this.o2?.ignoreDuplicates) continue
          Object.assign(trung, d, { id: trung.id ?? d.id }); kq.push(trung); continue
        }
        if (this.act === 'insert') {
          for (const k of kh) if (kho.some(r => k.every(c => d[c] !== undefined && eq(r[c], d[c])))) { return this.loi('duplicate key value violates unique constraint', '23505') }
        }
        kho.push(d); kq.push(d)
      }
      luu(); rows = kq
      if (!this.sel) return { data: null, error: null, count: null, status: 201 }
    } else if (this.act === 'update') {
      rows = kho.filter(khop)
      for (const r of rows) Object.assign(r, this.body)
      luu()
      if (!this.sel) return { data: null, error: null, count: null, status: 204 }
    } else if (this.act === 'delete') {
      rows = kho.filter(khop)
      D[this.t] = kho.filter(r => !rows.includes(r)); luu()
      if (!this.sel) return { data: null, error: null, count: null, status: 204 }
    } else rows = kho.filter(khop)

    const dem = rows.length
    for (let i = this.ord.length - 1; i >= 0; i--) { const [c, h] = this.ord[i]; rows = [...rows].sort((a, b) => h * so(a[c], b[c])) }
    if (this.rg) rows = rows.slice(this.rg[0], this.rg[1] + 1)
    if (this.lim != null) rows = rows.slice(0, this.lim)
    if (this.opt?.head) return { data: null, error: null, count: dem, status: 200 }
    rows = nhung(rows.map(r => ({ ...r })), this.cols, this.t)
    if (this.one) {
      if (rows.length === 1) return { data: rows[0], error: null, count: dem, status: 200 }
      if (rows.length === 0 && this.one === 'maybe') return { data: null, error: null, count: dem, status: 200 }
      return this.loi(rows.length === 0 ? 'JSON object requested, multiple (or no) rows returned' : 'multiple rows returned', 'PGRST116')
    }
    return { data: rows, error: null, count: dem, status: 200 }
  }
}

const kho = {}
export function createClient() {
  const c = {
    from: t => new QB(t),
    rpc: async () => ({ data: null, error: null }),
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: async () => ({ data: { user: { id: 'thu-admin', email: 'thu@localhost' } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
      mfa: { listFactors: async () => ({ data: { all: [], totp: [] }, error: null }) },
      admin: {
        createUser: async o => ({ data: { user: { id: uuid(), email: o?.email } }, error: null }),
        updateUserById: async () => ({ data: {}, error: null }),
        deleteUser: async () => ({ data: {}, error: null }),
        listUsers: async () => ({ data: { users: [] }, error: null }),
        getUserById: async id => ({ data: { user: { id } }, error: null }),
        mfa: { listFactors: async () => ({ data: { factors: [] }, error: null }), deleteFactor: async () => ({ data: {}, error: null }) },
      },
    },
    storage: {
      listBuckets: async () => ({ data: [], error: null }), createBucket: async () => ({ data: {}, error: null }),
      from: b => ({
        upload: async (p, f) => { kho[b + '/' + p] = f; return { data: { path: p }, error: null } },
        download: async p => (kho[b + '/' + p] ? { data: kho[b + '/' + p], error: null } : { data: null, error: { message: 'Không có file' } }),
        remove: async ps => { (ps || []).forEach(p => delete kho[b + '/' + p]); return { data: [], error: null } },
        list: async () => ({ data: Object.keys(kho).filter(k => k.startsWith(b + '/')).map(k => ({ name: k.slice(b.length + 1) })), error: null }),
        createSignedUrl: async p => ({ data: { signedUrl: '#' + p }, error: null }),
        getPublicUrl: p => ({ data: { publicUrl: '#' + p } }),
      }),
    },
  }
  return c
}
