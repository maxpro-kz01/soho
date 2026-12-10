// Заказы со столов: гость отправляет (POST), администратор меняет статус (PATCH)
import { sql, json, bad, body, str, int, isAdmin, orderOut } from './_lib.js';

const STATUSES = ['new', 'accepted', 'served', 'cancel'];

export async function POST(req) {
  const b = await body(req);
  if (!b) return bad('Пустой запрос');
  const zoneId = str(b.zoneId, 20), zone = str(b.zone, 80);
  if (!zoneId || !zone) return bad('Не указан стол');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 60) return bad('Пустой заказ');
  const items = [];
  for (const x of b.items) {
    const name = str(x && x.name, 120), qty = int(x && x.qty), price = int(x && x.price);
    if (!name || !(qty >= 1 && qty <= 99) || !(price >= 0 && price <= 1e7)) return bad('Ошибка в позиции заказа');
    items.push({ name, vol: str(x.vol, 30), qty, price });
  }
  const sum = items.reduce((a, x) => a + x.qty * x.price, 0);
  const sv = Math.round(sum * 0.15);
  const rows = await sql`INSERT INTO orders (zone_id, zone, items, sum, sv, total, note, phone, status, ts)
    VALUES (${zoneId}, ${zone}, ${JSON.stringify(items)}::jsonb, ${sum}, ${sv}, ${sum + sv},
            ${str(b.note, 300)}, ${str(b.phone, 30)}, 'new', ${Date.now()})
    RETURNING id`;
  return json({ id: String(rows[0].id) }, 201);
}

export async function PATCH(req) {
  if (!isAdmin(req)) return bad('Нужен вход в админку', 401);
  const id = int(new URL(req.url).searchParams.get('id'));
  const b = await body(req);
  if (!(id > 0) || !b || !STATUSES.includes(b.status)) return bad('Неверные данные');
  const rows = await sql`UPDATE orders SET status = ${b.status} WHERE id = ${id} RETURNING *`;
  if (!rows.length) return bad('Заказ не найден', 404);
  return json(orderOut(rows[0]));
}
