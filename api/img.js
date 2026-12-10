// Фото блюд, загруженные с телефона. GET ?id — картинка, POST — загрузка (администратор).
import { sql, json, bad, body, need, int, q } from './_lib.js';

export async function GET(req) {
  const id = int(q(req, 'id'));
  if (!(id > 0)) return new Response('Not found', { status: 404 });
  const r = await sql`SELECT mime, data FROM menu_images WHERE id = ${id}`;
  if (!r.length) return new Response('Not found', { status: 404 });
  return new Response(r[0].data, {
    headers: { 'content-type': r[0].mime, 'cache-control': 'public, max-age=31536000, immutable' },
  });
}

export async function POST(req) {
  const { err } = await need(req, 'admin');
  if (err) return err;
  const b = await body(req);
  const m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec((b && b.data) || '');
  if (!m) return bad('Нужна картинка JPEG, PNG или WebP');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 1.5 * 1024 * 1024) return bad('Фото слишком большое (больше 1,5 МБ)');
  const r = await sql`INSERT INTO menu_images (mime, data, created) VALUES (${m[1]}, ${buf}, ${Date.now()}) RETURNING id`;
  return json({ url: '/api/img?id=' + r[0].id }, 201);
}
