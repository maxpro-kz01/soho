// Общие функции API SOHO: база Neon, ответы, вход сотрудников
import { neon } from '@neondatabase/serverless';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const sql = neon(process.env.DATABASE_URL);

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const bad = (msg, status = 400) => json({ error: msg }, status);

export async function body(req) {
  try { return await req.json(); } catch { return null; }
}

export const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const int = (v) => (v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? Math.round(+v) : NaN);
export const phoneKey = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  return d.length >= 10 ? '7' + d.slice(-10) : '';
};
export const q = (req, k) => new URL(req.url).searchParams.get(k);

// Кызылорда: UTC+5 круглый год
export const KZ = 5 * 3600e3;
export const dayOf = (ts) => new Date(ts + KZ).toISOString().slice(0, 10);
export const today = () => dayOf(Date.now());

// ---- пароли сотрудников ----
export function hashPass(p) {
  const salt = randomBytes(16).toString('base64url');
  return 's1$' + salt + '$' + scryptSync(String(p), salt, 32).toString('base64url');
}
export function checkPass(p, stored) {
  const [v, salt, h] = String(stored).split('$');
  if (v !== 's1' || !salt || !h) return false;
  const a = Buffer.from(h, 'base64url'), b = scryptSync(String(p), salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---- токен входа: id.срок.подпись ----
const SECRET = process.env.ADMIN_SECRET || '';
const sign = (s) => createHmac('sha256', SECRET).update(s).digest('base64url');

export function makeToken(uid, hours = 14) {
  const s = uid + '.' + (Date.now() + hours * 3600e3);
  return s + '.' + sign(s);
}

/** Сотрудник по токену или null. Отключённый сотрудник сразу теряет доступ. */
export async function auth(req) {
  if (!SECRET) return null;
  const h = req.headers.get('authorization') || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [uid, exp, sig] = t.split('.');
  if (!uid || !exp || !sig || !(+exp > Date.now())) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(uid + '.' + exp));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const r = await sql`SELECT id, username, name, role FROM users WHERE id = ${+uid} AND active`;
  return r[0] || null;
}

/** Доступ: 'staff' — любой сотрудник, 'admin' — только администратор. */
export async function need(req, role = 'staff') {
  const u = await auth(req);
  if (!u) return { err: bad('Нужен вход в админку', 401) };
  if (role === 'admin' && u.role !== 'admin') return { err: bad('Это доступно только администратору', 403) };
  return { u };
}

export const clientIp = (req) =>
  (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';

export async function getSetting(key, dflt) {
  const r = await sql`SELECT value FROM settings WHERE key = ${key}`;
  if (!r.length) return dflt;
  try { return JSON.parse(r[0].value); } catch { return dflt; }
}
export const setSetting = (key, val) =>
  sql`INSERT INTO settings (key, value) VALUES (${key}, ${JSON.stringify(val)})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;

export const SERVICE_DEFAULT = { enabled: true, percent: 15 };

export async function openShift() {
  const r = await sql`SELECT * FROM shifts WHERE closed_at IS NULL LIMIT 1`;
  return r[0] || null;
}

// Строки базы → объекты, которые ждёт приложение
export const orderOut = (r) => ({
  id: String(r.id), number: r.number, zoneId: r.zone_id, zone: r.zone, items: r.items, sum: r.sum, sv: r.sv,
  total: r.total, note: r.note, phone: r.phone, status: r.status, ts: Number(r.ts),
  paid: r.bill_id != null, billId: r.bill_id != null ? String(r.bill_id) : null,
});
export const bookingOut = (r) => ({
  id: String(r.id), cab: r.cab, table: r.table_id, zone: r.zone, date: r.date, time: r.time,
  guests: r.guests, name: r.name, phone: r.phone, note: r.note, status: r.status, src: r.src,
  check: r.check_sum, ts: Number(r.ts),
});
export const clientOut = (r) => ({
  id: r.id, name: r.name, birthday: r.birthday, tags: r.tags, note: r.note,
  manualVisits: r.manual_visits, manualSpent: r.manual_spent, created: r.created ? Number(r.created) : 0,
});
