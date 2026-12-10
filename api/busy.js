// Занятые столы террасы на ближайшие дни — для гостей, без имён и телефонов
import { sql, json } from './_lib.js';

export async function GET() {
  const from = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  const rows = await sql`SELECT table_id, date::text AS date FROM bookings
    WHERE table_id IS NOT NULL AND date >= ${from} AND status IN ('new','confirmed','arrived')`;
  return json(rows.map((r) => ({ table: r.table_id, date: r.date, status: 'confirmed' })));
}
