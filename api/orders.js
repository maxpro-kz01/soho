// Заказы со столов: гость отправляет (POST), сотрудник ведёт по статусам (PATCH)
import { sql, json, bad, body, str, int, need, orderOut, q, today, getSetting } from './_lib.js';

const STATUSES = ['new', 'preparing', 'ready', 'done', 'cancelled'];

/** Цены из меню в базе (если меню уже редактировали в админке), иначе цены из приложения. */
async function priceMap() {
  const m = await getSetting('menu', null);
  if (!m || !Array.isArray(m.cats)) return null;
  const map = new Map();
  for (const c of m.cats) for (const i of c.items || []) if (!i.off && !c.off) map.set(i.id, i);
  return map;
}

export async function POST(req) {
  const b = await body(req);
  if (!b) return bad('Пустой запрос');
  const zoneId = str(b.zoneId, 20), zone = str(b.zone, 80);
  if (!zoneId || !zone) return bad('Не указан стол');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 60) return bad('Пустой заказ');
  const pm = await priceMap();
  const items = [];
  for (const x of b.items) {
    const qty = int(x && x.qty);
    if (!(qty >= 1 && qty <= 99)) return bad('Ошибка в позиции заказа');
    const id = str(x.id, 60);
    if (pm) {
      const m = pm.get(id);
      if (!m) return bad(`«${str(x.name, 80) || 'Позиция'}» сейчас нет в меню. Обновите страницу`);
      items.push({ id, name: m.name, vol: m.vol || '', qty, price: m.price });
      continue;
    }
    const name = str(x.name, 120), price = int(x.price);
    if (!name || !(price >= 0 && price <= 1e7)) return bad('Ошибка в позиции заказа');
    items.push({ id, name, vol: str(x.vol, 30), qty, price });
  }
  const svc = await getSetting('service', { enabled: true, percent: 15 });
  const sum = items.reduce((a, x) => a + x.qty * x.price, 0);
  const sv = svc.enabled ? Math.round((sum * svc.percent) / 100) : 0;
  const day = today();
  const rows = await sql`INSERT INTO orders (zone_id, zone, items, sum, sv, total, note, phone, status, ts, day, number)
    VALUES (${zoneId}, ${zone}, ${JSON.stringify(items)}::jsonb, ${sum}, ${sv}, ${sum + sv},
            ${str(b.note, 300)}, ${str(b.phone, 30)}, 'new', ${Date.now()}, ${day},
            (SELECT COALESCE(MAX(number), 0) + 1 FROM orders WHERE day = ${day}))
    RETURNING id, number`;
  return json({ id: String(rows[0].id), number: rows[0].number }, 201);
}

export async function PATCH(req) {
  const { err } = await need(req);
  if (err) return err;
  const id = int(q(req, 'id'));
  const b = await body(req);
  if (!(id > 0) || !b || !STATUSES.includes(b.status)) return bad('Неверные данные');
  const cur = await sql`SELECT bill_id FROM orders WHERE id = ${id}`;
  if (!cur.length) return bad('Заказ не найден', 404);
  if (cur[0].bill_id != null && b.status === 'cancelled') return bad('Заказ уже оплачен — отменить нельзя');
  const rows = await sql`UPDATE orders SET status = ${b.status} WHERE id = ${id} RETURNING *`;
  return json(orderOut(rows[0]));
}
