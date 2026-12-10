// Отчёты по оплаченным счетам за период (только администратор). ?from&to, &csv=1 — выгрузка
import { sql, json, bad, need, q } from './_lib.js';

const METHODS = { kaspi: 'Kaspi', halyk: 'Halyk', cash: 'Наличные' };
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

export async function GET(req) {
  const { err } = await need(req, 'admin');
  if (err) return err;
  const from = q(req, 'from'), to = q(req, 'to');
  if (!isDay(from) || !isDay(to) || from > to) return bad('Неверный период');

  if (q(req, 'csv')) {
    const rows = await sql`SELECT b.*, u.name AS uname, u.username FROM bills b LEFT JOIN users u ON u.id = b.user_id
      WHERE b.day BETWEEN ${from} AND ${to} ORDER BY b.paid_at`;
    const c = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const fmt = (ts) => new Date(Number(ts) + 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
    const lines = [['Счёт', 'Дата и время', 'Кабинка / стол', 'Блюда', 'Обслуживание', 'Итого', 'Оплата', 'Закрыл']]
      .concat(rows.map((r) => [r.id, fmt(r.paid_at), r.zone, r.subtotal, r.service, r.total, METHODS[r.method], r.uname || r.username || '']));
    return new Response('﻿' + lines.map((l) => l.map(c).join(';')).join('\r\n'), {
      headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="soho-${from}_${to}.csv"`, 'cache-control': 'no-store' },
    });
  }

  const [tot, byDay, byMethod, byZone, top] = await sql.transaction([
    sql`SELECT coalesce(sum(total),0)::int AS revenue, count(*)::int AS bills, coalesce(sum(service),0)::int AS service
        FROM bills WHERE day BETWEEN ${from} AND ${to}`,
    sql`SELECT day::text AS day, sum(total)::int AS revenue, count(*)::int AS bills FROM bills
        WHERE day BETWEEN ${from} AND ${to} GROUP BY day ORDER BY day`,
    sql`SELECT method, sum(total)::int AS revenue, count(*)::int AS bills FROM bills
        WHERE day BETWEEN ${from} AND ${to} GROUP BY method ORDER BY revenue DESC`,
    sql`SELECT zone, sum(total)::int AS revenue, count(*)::int AS bills FROM bills
        WHERE day BETWEEN ${from} AND ${to} GROUP BY zone ORDER BY revenue DESC`,
    sql`SELECT i->>'name' AS name, sum((i->>'qty')::int)::int AS qty, sum((i->>'qty')::int * (i->>'price')::int)::int AS revenue
        FROM orders o JOIN bills b ON b.id = o.bill_id, jsonb_array_elements(o.items) i
        WHERE b.day BETWEEN ${from} AND ${to} AND o.status <> 'cancelled'
        GROUP BY 1 ORDER BY qty DESC, revenue DESC LIMIT 20`,
  ]);
  const t = tot[0];
  return json({
    from, to, revenue: t.revenue, bills: t.bills, service: t.service, avgCheck: t.bills ? Math.round(t.revenue / t.bills) : 0,
    byDay, byMethod: byMethod.map((r) => ({ ...r, label: METHODS[r.method] })), byZone, top,
  });
}
