// Карточка гостя в CRM: создать или обновить (PUT ?id=7XXXXXXXXXX)
import { sql, json, bad, body, str, int, isAdmin, phoneKey } from './_lib.js';

export async function PUT(req) {
  if (!isAdmin(req)) return bad('Нужен вход в админку', 401);
  const id = phoneKey(new URL(req.url).searchParams.get('id'));
  const b = await body(req);
  if (!id || !b) return bad('Неверные данные');
  const name = str(b.name, 80);
  if (!name) return bad('Укажите имя');
  const tags = Array.isArray(b.tags) ? b.tags.filter((t) => t === 'vip' || t === 'black') : [];
  const birthday = /^\d{4}-\d{2}-\d{2}$/.test(b.birthday || '') ? b.birthday : '';
  const mv = Math.max(0, int(b.manualVisits) || 0), ms = Math.max(0, int(b.manualSpent) || 0);
  const created = int(b.created) > 0 ? int(b.created) : null;
  await sql`INSERT INTO clients (id, name, birthday, tags, note, manual_visits, manual_spent, created)
    VALUES (${id}, ${name}, ${birthday}, ${JSON.stringify(tags)}::jsonb, ${str(b.note, 1000)}, ${mv}, ${ms}, ${created})
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, birthday = EXCLUDED.birthday, tags = EXCLUDED.tags,
      note = EXCLUDED.note, manual_visits = EXCLUDED.manual_visits, manual_spent = EXCLUDED.manual_spent,
      created = COALESCE(clients.created, EXCLUDED.created)`;
  return json({ ok: true });
}
