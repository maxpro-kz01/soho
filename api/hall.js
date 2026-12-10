// Зал: какие кабинки и столы сейчас с открытым счётом (GET) и закрытие счёта с оплатой (POST ?zone=)
import { sql, json, bad, body, need, q, str, getSetting, SERVICE_DEFAULT, openShift, orderOut, dayOf } from './_lib.js';

const METHODS = { kaspi: 'Kaspi', halyk: 'Halyk', cash: 'Наличные' };

export async function GET(req) {
  const { err } = await need(req);
  if (err) return err;
  const rows = await sql`SELECT * FROM orders WHERE bill_id IS NULL AND status <> 'cancelled' ORDER BY ts`;
  const zones = new Map();
  for (const r of rows) {
    const o = orderOut(r);
    const z = zones.get(o.zoneId) || { zoneId: o.zoneId, zone: o.zone, subtotal: 0, orders: [] };
    z.subtotal += o.sum;
    z.orders.push(o);
    zones.set(o.zoneId, z);
  }
  return json({ service: await getSetting('service', SERVICE_DEFAULT), zones: [...zones.values()] });
}

export async function POST(req) {
  const { u, err } = await need(req);
  if (err) return err;
  const zoneId = str(q(req, 'zone'), 20);
  const b = await body(req);
  if (!zoneId || !b || !METHODS[b.method]) return bad('Выберите способ оплаты');
  const shift = await openShift();
  if (!shift) return bad('Смена не открыта. Откройте смену в разделе «Смена», потом закройте стол');
  const orders = await sql`SELECT id, zone, sum FROM orders WHERE zone_id = ${zoneId} AND bill_id IS NULL AND status <> 'cancelled'`;
  if (!orders.length) return bad('На этом столе нет открытого счёта — возможно, его уже закрыли', 409);
  const svc = await getSetting('service', SERVICE_DEFAULT);
  const pct = svc.enabled && b.service ? Math.min(50, Math.max(0, Number(b.percent) || 0)) : 0;
  const subtotal = orders.reduce((a, o) => a + o.sum, 0);
  const service = orders.reduce((a, o) => a + Math.round((o.sum * pct) / 100), 0);
  const now = Date.now();
  const ids = orders.map((o) => Number(o.id));
  const [bill] = await sql.transaction([
    sql`INSERT INTO bills (zone_id, zone, shift_id, subtotal, service, percent, total, method, paid_at, day, user_id)
        VALUES (${zoneId}, ${orders[0].zone}, ${shift.id}, ${subtotal}, ${service}, ${pct}, ${subtotal + service},
                ${b.method}, ${now}, ${dayOf(now)}, ${u.id})
        RETURNING id, total`,
    sql`UPDATE orders SET bill_id = currval(pg_get_serial_sequence('bills','id')),
          status = CASE WHEN status = 'cancelled' THEN status ELSE 'done' END
        WHERE id = ANY(${ids}) AND bill_id IS NULL`,
  ]);
  return json({ id: String(bill[0].id), total: bill[0].total, method: METHODS[b.method] });
}
