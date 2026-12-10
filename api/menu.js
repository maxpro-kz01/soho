// Меню из базы. GET — для гостей (menu: null, пока меню не правили в админке). PUT — сохраняет администратор.
import { json, bad, body, str, int, need, getSetting, setSetting, SERVICE_DEFAULT } from './_lib.js';

export async function GET() {
  return json({ menu: await getSetting('menu', null), service: await getSetting('service', SERVICE_DEFAULT) });
}

export async function PUT(req) {
  const { err } = await need(req, 'admin');
  if (err) return err;
  const b = await body(req);
  const m = b && b.menu;
  if (!m || !Array.isArray(m.cats) || !m.cats.length || m.cats.length > 80) return bad('Неверное меню');
  const ids = new Set();
  const cats = [];
  for (const c of m.cats) {
    const id = str(c.id, 40), t = str(c.t, 60);
    if (!id || !t || ids.has(id)) return bad('Ошибка в категории ' + (t || id));
    ids.add(id);
    const items = [];
    for (const i of Array.isArray(c.items) ? c.items.slice(0, 300) : []) {
      const iid = str(i.id, 60), name = str(i.name, 120), price = int(i.price);
      if (!iid || ids.has(iid)) return bad('Повтор блюда: ' + name);
      if (!name || !(price >= 0 && price <= 1e7)) return bad('Проверьте название и цену: ' + (name || 'без названия'));
      ids.add(iid);
      const img = str(i.img, 200);
      items.push({
        id: iid, name, desc: str(i.desc, 300), price, vol: str(i.vol, 30),
        f: str(i.f, 5).replace(/[^nsz]/g, ''), img: /^(img\/|\/api\/img\?id=)/.test(img) ? img : '',
        big: /^img\//.test(i.big || '') ? str(i.big, 200) : '', off: !!i.off,
      });
    }
    cats.push({ id, g: c.g === 'bar' ? 'bar' : 'kitchen', t, n: str(c.n, 200), off: !!c.off, items });
  }
  await setSetting('menu', { v: 1, saved: Date.now(), cats });
  return json({ ok: true });
}
