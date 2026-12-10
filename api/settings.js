// Настройки заведения: процент обслуживания. GET — сотрудники, PUT — администратор
import { json, bad, body, need, getSetting, setSetting, SERVICE_DEFAULT } from './_lib.js';

export async function GET(req) {
  const { err } = await need(req);
  if (err) return err;
  return json({ service: await getSetting('service', SERVICE_DEFAULT) });
}

export async function PUT(req) {
  const { err } = await need(req, 'admin');
  if (err) return err;
  const b = await body(req);
  const s = b && b.service;
  const pct = Number(s && s.percent);
  if (!s || !(pct >= 0 && pct <= 50)) return bad('Процент обслуживания — от 0 до 50');
  await setSetting('service', { enabled: !!s.enabled, percent: Math.round(pct * 10) / 10 });
  return json({ ok: true });
}
