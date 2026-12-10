// Всё для админки одним запросом: заказы, брони, карточки гостей
import { sql, json, bad, isAdmin, orderOut, bookingOut, clientOut } from './_lib.js';

export async function GET(req) {
  if (!isAdmin(req)) return bad('Нужен вход в админку', 401);
  const since = Date.now() - 400 * 86400e3;
  const [orders, bookings, clients] = await sql.transaction([
    sql`SELECT * FROM orders WHERE ts > ${since} ORDER BY ts DESC LIMIT 3000`,
    sql`SELECT id, cab, table_id, zone, date::text AS date, time, guests, name, phone, note, status, src, check_sum, ts
        FROM bookings WHERE ts > ${since} OR date >= CURRENT_DATE ORDER BY ts DESC LIMIT 3000`,
    sql`SELECT * FROM clients`,
  ]);
  return json({ orders: orders.map(orderOut), bookings: bookings.map(bookingOut), clients: clients.map(clientOut) });
}
