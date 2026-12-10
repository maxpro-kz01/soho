// Брони: гость или администратор создаёт (POST), администратор меняет статус и сумму чека (PATCH)
import { sql, json, bad, body, str, int, isAdmin, phoneKey } from './_lib.js';

const STATUSES = ['new', 'confirmed', 'arrived', 'cancel'];
const LIVE = ['new', 'confirmed', 'arrived'];

export async function POST(req) {
  const b = await body(req);
  if (!b) return bad('Пустой запрос');
  const admin = isAdmin(req);
  const cab = int(b.cab), guests = int(b.guests);
  const zone = str(b.zone, 80), date = str(b.date, 10), time = str(b.time, 5);
  const name = str(b.name, 80), phone = str(b.phone, 30), table = b.table ? str(String(b.table), 10) : null;
  if (!(cab >= 1 && cab <= 20) || !zone) return bad('Не выбрана кабинка или стол');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return bad('Неверная дата или время');
  if (!admin && date < new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10)) return bad('Дата уже прошла');
  if (!(guests >= 1 && guests <= 200)) return bad('Неверное количество гостей');
  if (!name || !phoneKey(phone)) return bad('Укажите имя и телефон');
  if (table) {
    const busy = await sql`SELECT 1 FROM bookings WHERE table_id = ${table} AND date = ${date}
      AND status = ANY(${LIVE}) LIMIT 1`;
    if (busy.length) return bad('Этот стол уже занят на выбранную дату', 409);
  }
  const status = admin && b.status === 'confirmed' ? 'confirmed' : 'new';
  const src = admin && b.src === 'admin' ? 'admin' : 'client';
  const rows = await sql`INSERT INTO bookings (cab, table_id, zone, date, time, guests, name, phone, note, status, src, ts)
    VALUES (${cab}, ${table}, ${zone}, ${date}, ${time}, ${guests}, ${name}, ${phone}, ${str(b.note, 400)},
            ${status}, ${src}, ${Date.now()})
    RETURNING id`;
  return json({ id: String(rows[0].id) }, 201);
}

export async function PATCH(req) {
  if (!isAdmin(req)) return bad('Нужен вход в админку', 401);
  const id = int(new URL(req.url).searchParams.get('id'));
  const b = await body(req);
  if (!(id > 0) || !b) return bad('Неверные данные');
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return bad('Неверный статус');
    const r = await sql`UPDATE bookings SET status = ${b.status} WHERE id = ${id} RETURNING id`;
    if (!r.length) return bad('Бронь не найдена', 404);
  }
  if (b.check !== undefined) {
    const c = int(b.check);
    if (!(c >= 0 && c <= 1e8)) return bad('Неверная сумма чека');
    const r = await sql`UPDATE bookings SET check_sum = ${c} WHERE id = ${id} RETURNING id`;
    if (!r.length) return bad('Бронь не найдена', 404);
  }
  return json({ ok: true });
}
