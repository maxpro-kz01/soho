// Смена и касса. GET ?a=current|history|bills · POST ?a=open|cash|close
import { sql, json, bad, body, int, str, need, q, openShift } from './_lib.js';

async function summary(shift) {
  const [sales, entries, bills, unpaid] = await sql.transaction([
    sql`SELECT method, sum(total)::int AS sum, count(*)::int AS count FROM bills WHERE shift_id = ${shift.id} GROUP BY method`,
    sql`SELECT id, kind, amount, note, ts FROM cash_entries WHERE shift_id = ${shift.id} ORDER BY ts`,
    sql`SELECT b.id, b.zone, b.subtotal, b.service, b.total, b.method, b.paid_at, u.name AS uname, u.username
        FROM bills b LEFT JOIN users u ON u.id = b.user_id WHERE b.shift_id = ${shift.id} ORDER BY b.paid_at DESC`,
    sql`SELECT coalesce(sum(total), 0)::int AS sum, count(DISTINCT zone_id)::int AS tables
        FROM orders WHERE bill_id IS NULL AND status <> 'cancelled'`,
  ]);
  const cashSales = sales.filter((s) => s.method === 'cash').reduce((a, s) => a + s.sum, 0);
  const inOut = entries.reduce((a, e) => a + (e.kind === 'in' ? e.amount : -e.amount), 0);
  return {
    shift: { id: shift.id, openedAt: Number(shift.opened_at), openingCash: shift.opening_cash },
    sales,
    totalSales: sales.reduce((a, s) => a + s.sum, 0),
    billsCount: bills.length,
    bills: bills.map((b) => ({ ...b, id: String(b.id), paid_at: Number(b.paid_at), by: b.uname || b.username || '' })),
    cashEntries: entries.map((e) => ({ ...e, ts: Number(e.ts) })),
    expectedCash: shift.opening_cash + cashSales + inOut,
    unpaidSum: unpaid[0].sum,
    openTables: unpaid[0].tables,
  };
}

export async function GET(req) {
  const { err } = await need(req);
  if (err) return err;
  const a = q(req, 'a');
  if (a === 'history') {
    const rows = await sql`SELECT s.*, (SELECT coalesce(sum(total),0)::int FROM bills WHERE shift_id = s.id) AS sales
      FROM shifts s WHERE closed_at IS NOT NULL ORDER BY opened_at DESC LIMIT 60`;
    return json(rows.map((r) => ({ id: r.id, openedAt: Number(r.opened_at), closedAt: Number(r.closed_at),
      openingCash: r.opening_cash, closingCash: r.closing_cash, expectedCash: r.expected_cash, sales: r.sales, note: r.note })));
  }
  const s = await openShift();
  return json(s ? await summary(s) : null);
}

export async function POST(req) {
  const { u, err } = await need(req);
  if (err) return err;
  const a = q(req, 'a');
  const b = (await body(req)) || {};
  const cur = await openShift();

  if (a === 'open') {
    if (cur) return bad('Смена уже открыта');
    const cash = int(b.openingCash);
    if (!(cash >= 0 && cash <= 1e9)) return bad('Укажите наличные на старте');
    try {
      await sql`INSERT INTO shifts (opened_at, opened_by, opening_cash) VALUES (${Date.now()}, ${u.id}, ${cash})`;
    } catch {
      return bad('Смена уже открыта');
    }
    return json(await summary(await openShift()), 201);
  }
  if (!cur) return bad('Смена не открыта');

  if (a === 'cash') {
    const amount = int(b.amount);
    if (!['in', 'out'].includes(b.kind) || !(amount > 0 && amount <= 1e9)) return bad('Укажите сумму');
    await sql`INSERT INTO cash_entries (shift_id, kind, amount, note, ts)
      VALUES (${cur.id}, ${b.kind}, ${amount}, ${str(b.note, 200)}, ${Date.now()})`;
    return json(await summary(cur));
  }

  if (a === 'close') {
    const closing = int(b.closingCash);
    if (!(closing >= 0 && closing <= 1e9)) return bad('Укажите, сколько денег в кассе');
    const s = await summary(cur);
    await sql`UPDATE shifts SET closed_at = ${Date.now()}, closed_by = ${u.id}, closing_cash = ${closing},
      expected_cash = ${s.expectedCash}, note = ${str(b.note, 300)} WHERE id = ${cur.id}`;
    return json({ ...s, closingCash: closing, difference: closing - s.expectedCash });
  }
  return bad('Неизвестный запрос', 404);
}
