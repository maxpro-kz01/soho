// Вход в админку по PIN. После 8 неверных попыток за 15 минут — пауза.
import { sql, json, bad, body, str, makeToken, pinHash, clientIp } from './_lib.js';

export async function POST(req) {
  const ip = clientIp(req), now = Date.now();
  const fails = await sql`SELECT count(*)::int AS n FROM login_fail WHERE ip = ${ip} AND ts > ${now - 15 * 60e3}`;
  if (fails[0].n >= 8) return bad('Слишком много попыток. Подождите 15 минут.', 429);
  const b = await body(req);
  const pin = str(b && b.pin, 12);
  const row = await sql`SELECT value FROM settings WHERE key = 'pin_hash'`;
  const ok = row.length ? pinHash(pin) === row[0].value : pin !== '' && pin === (process.env.ADMIN_PIN || '');
  if (!ok) {
    await sql`INSERT INTO login_fail (ip, ts) VALUES (${ip}, ${now})`;
    return bad('Неверный PIN', 401);
  }
  await sql`DELETE FROM login_fail WHERE ip = ${ip} OR ts < ${now - 86400e3}`;
  return json({ token: makeToken(12) });
}
