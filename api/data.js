// Всё для админки одним запросом: заказы, брони, гости, кто вошёл, открыта ли смена
import { sql, json, need, orderOut, bookingOut, clientOut, getSetting, SERVICE_DEFAULT } from './_lib.js';

export async function GET(req) {
  const { u, err } = await need(req);
  if (err) return err;
  const since = Date.now() - 400 * 86400e3;
  const [orders, bookings, clients, shift] = await sql.transaction([
    sql`SELECT * FROM orders WHERE ts > ${since} OR bill_id IS NULL ORDER BY ts DESC LIMIT 4000`,
    sql`SELECT id, cab, table_id, zone, date::text AS date, time, guests, name, phone, note, status, src, check_sum, ts
        FROM bookings WHERE ts > ${since} OR date >= CURRENT_DATE ORDER BY ts DESC LIMIT 4000`,
    sql`SELECT * FROM clients`,
    sql`SELECT id, opened_at FROM shifts WHERE closed_at IS NULL LIMIT 1`,
  ]);
  return json({
    me: u,
    service: await getSetting('service', SERVICE_DEFAULT),
    shift: shift[0] ? { id: shift[0].id, openedAt: Number(shift[0].opened_at) } : null,
    orders: orders.map(orderOut),
    bookings: bookings.map(bookingOut),
    clients: clients.map(clientOut),
  });
}
