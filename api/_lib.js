// Общие функции API SOHO: база Neon, ответы, проверка входа администратора
import { neon } from '@neondatabase/serverless';
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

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
export const int = (v) => (v !== null && v !== '' && Number.isFinite(+v) ? Math.round(+v) : NaN);
export const phoneKey = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  return d.length >= 10 ? '7' + d.slice(-10) : '';
};

// ---- токен администратора: exp.подпись ----
const SECRET = process.env.ADMIN_SECRET || '';
const sign = (s) => createHmac('sha256', SECRET).update(s).digest('base64url');

export function makeToken(hours = 12) {
  const exp = String(Date.now() + hours * 3600e3);
  return exp + '.' + sign(exp);
}

export function isAdmin(req) {
  if (!SECRET) return false;
  const h = req.headers.get('authorization') || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [exp, sig] = t.split('.');
  if (!exp || !sig || !(+exp > Date.now())) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(exp));
  return a.length === b.length && timingSafeEqual(a, b);
}

export const pinHash = (pin) => createHash('sha256').update(SECRET + ':' + pin).digest('hex');

export const clientIp = (req) =>
  (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';

// Строки базы → объекты, которые ждёт приложение
export const orderOut = (r) => ({
  id: String(r.id), zoneId: r.zone_id, zone: r.zone, items: r.items, sum: r.sum, sv: r.sv,
  total: r.total, note: r.note, phone: r.phone, status: r.status, ts: Number(r.ts),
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
