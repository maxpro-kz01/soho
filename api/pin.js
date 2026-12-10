// Смена PIN администратора
import { sql, json, bad, body, str, isAdmin, pinHash } from './_lib.js';

export async function POST(req) {
  if (!isAdmin(req)) return bad('Нужен вход в админку', 401);
  const b = await body(req);
  const pin = str(b && b.pin, 12);
  if (!/^\d{4,8}$/.test(pin)) return bad('PIN — от 4 до 8 цифр');
  await sql`INSERT INTO settings (key, value) VALUES ('pin_hash', ${pinHash(pin)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  return json({ ok: true });
}
