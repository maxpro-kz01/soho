// Вход сотрудников и управление ими.
// POST ?a=login {username,password} · GET ?a=me · GET ?a=users · POST ?a=user · POST ?a=pass
import { sql, json, bad, body, str, int, need, makeToken, hashPass, checkPass, clientIp, q } from './_lib.js';

const pub = (r) => ({ id: r.id, username: r.username, name: r.name, role: r.role, active: r.active });

export async function GET(req) {
  const a = q(req, 'a');
  if (a === 'me') {
    const { u, err } = await need(req);
    return err || json({ user: u });
  }
  if (a === 'users') {
    const { err } = await need(req, 'admin');
    if (err) return err;
    const rows = await sql`SELECT * FROM users ORDER BY active DESC, role, username`;
    return json(rows.map(pub));
  }
  return bad('Неизвестный запрос', 404);
}

export async function POST(req) {
  const a = q(req, 'a');
  const b = (await body(req)) || {};

  if (a === 'login') {
    const ip = clientIp(req), now = Date.now();
    const fails = await sql`SELECT count(*)::int AS n FROM login_fail WHERE ip = ${ip} AND ts > ${now - 15 * 60e3}`;
    if (fails[0].n >= 8) return bad('Слишком много попыток. Подождите 15 минут.', 429);
    const username = str(b.username, 40).toLowerCase(), password = typeof b.password === 'string' ? b.password : '';
    const r = await sql`SELECT * FROM users WHERE lower(username) = ${username} AND active`;
    if (!r.length || !checkPass(password, r[0].pass)) {
      await sql`INSERT INTO login_fail (ip, ts) VALUES (${ip}, ${now})`;
      return bad('Неверный логин или пароль', 401);
    }
    await sql`DELETE FROM login_fail WHERE ip = ${ip} OR ts < ${now - 86400e3}`;
    return json({ token: makeToken(r[0].id), user: pub(r[0]) });
  }

  if (a === 'pass') {
    const { u, err } = await need(req);
    if (err) return err;
    const r = await sql`SELECT pass FROM users WHERE id = ${u.id}`;
    if (!checkPass(b.old || '', r[0].pass)) return bad('Текущий пароль неверный');
    if (typeof b.new !== 'string' || b.new.length < 6) return bad('Новый пароль — не короче 6 символов');
    await sql`UPDATE users SET pass = ${hashPass(b.new)} WHERE id = ${u.id}`;
    return json({ ok: true });
  }

  if (a === 'user') {
    const { u, err } = await need(req, 'admin');
    if (err) return err;
    const id = int(b.id);
    const username = str(b.username, 40).toLowerCase(), name = str(b.name, 60);
    const role = b.role === 'admin' ? 'admin' : 'staff', active = b.active !== false;
    const pw = typeof b.password === 'string' ? b.password : '';
    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) return bad('Логин: от 3 символов, латиница, цифры, точка или дефис');
    if (pw && pw.length < 6) return bad('Пароль — не короче 6 символов');
    if (id > 0) {
      if (id === u.id && (role !== 'admin' || !active)) return bad('Нельзя снять права или отключить самого себя');
      const dup = await sql`SELECT 1 FROM users WHERE lower(username) = ${username} AND id <> ${id}`;
      if (dup.length) return bad('Такой логин уже занят');
      const r = await sql`UPDATE users SET username = ${username}, name = ${name}, role = ${role}, active = ${active}
        WHERE id = ${id} RETURNING *`;
      if (!r.length) return bad('Сотрудник не найден', 404);
      if (pw) await sql`UPDATE users SET pass = ${hashPass(pw)} WHERE id = ${id}`;
      return json(pub(r[0]));
    }
    if (!pw) return bad('Задайте пароль');
    const dup = await sql`SELECT 1 FROM users WHERE lower(username) = ${username}`;
    if (dup.length) return bad('Такой логин уже занят');
    const r = await sql`INSERT INTO users (username, name, pass, role, active, created)
      VALUES (${username}, ${name}, ${hashPass(pw)}, ${role}, ${active}, ${Date.now()}) RETURNING *`;
    return json(pub(r[0]), 201);
  }
  return bad('Неизвестный запрос', 404);
}
