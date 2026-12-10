-- SOHO, админка как у Croissant: сотрудники, смены, касса, счета столов, меню в базе.
-- Применяется один раз поверх 001 (orders, bookings, clients, settings, login_fail).

ALTER TABLE orders DROP CONSTRAINT orders_status_check;
UPDATE orders SET status = CASE status WHEN 'accepted' THEN 'preparing' WHEN 'served' THEN 'done' WHEN 'cancel' THEN 'cancelled' ELSE status END;
ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN ('new','preparing','ready','done','cancelled'));
ALTER TABLE orders ADD COLUMN number int NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN day date NOT NULL DEFAULT CURRENT_DATE;
ALTER TABLE orders ADD COLUMN bill_id bigint;
CREATE INDEX orders_day_idx ON orders (day);
CREATE INDEX orders_open_idx ON orders (zone_id) WHERE bill_id IS NULL;

CREATE TABLE users (
  id serial PRIMARY KEY,
  username text NOT NULL UNIQUE,
  name text NOT NULL DEFAULT '',
  pass text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','staff')),
  active boolean NOT NULL DEFAULT true,
  created bigint NOT NULL
);

CREATE TABLE shifts (
  id serial PRIMARY KEY,
  opened_at bigint NOT NULL,
  opened_by int,
  opening_cash int NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  closed_at bigint,
  closed_by int,
  closing_cash int,
  expected_cash int,
  note text NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX shifts_one_open ON shifts ((closed_at IS NULL)) WHERE closed_at IS NULL;

CREATE TABLE cash_entries (
  id serial PRIMARY KEY,
  shift_id int NOT NULL REFERENCES shifts(id),
  kind text NOT NULL CHECK (kind IN ('in','out')),
  amount int NOT NULL CHECK (amount > 0),
  note text NOT NULL DEFAULT '',
  ts bigint NOT NULL
);

CREATE TABLE bills (
  id bigserial PRIMARY KEY,
  zone_id text NOT NULL,
  zone text NOT NULL,
  shift_id int NOT NULL REFERENCES shifts(id),
  subtotal int NOT NULL CHECK (subtotal >= 0),
  service int NOT NULL DEFAULT 0 CHECK (service >= 0),
  percent numeric NOT NULL DEFAULT 0,
  total int NOT NULL CHECK (total >= 0),
  method text NOT NULL CHECK (method IN ('kaspi','halyk','cash')),
  paid_at bigint NOT NULL,
  day date NOT NULL,
  user_id int
);
CREATE INDEX bills_day_idx ON bills (day);
CREATE INDEX bills_shift_idx ON bills (shift_id);

CREATE TABLE menu_images (
  id serial PRIMARY KEY,
  mime text NOT NULL,
  data bytea NOT NULL,
  created bigint NOT NULL
);
