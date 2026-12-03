create table public.public_watchlist (
  section public.stock_horizon not null,
  row_position smallint not null check (row_position between 1 and 10),
  symbol text not null check (symbol ~ '^[A-Z0-9][A-Z0-9&-]{0,24}$'),
  entry_price numeric(14,2) not null check (entry_price > 0),
  target numeric(14,2) not null check (target > entry_price),
  stop_loss numeric(14,2) check (stop_loss > 0 and stop_loss < entry_price),
  time_frame text not null check (char_length(trim(time_frame)) between 1 and 40),
  entry_note text not null default '' check (char_length(entry_note) <= 120),
  extra_targets numeric(14,2)[] not null default '{}' check (cardinality(extra_targets) <= 8),
  primary key (section, row_position)
);

alter table public.public_watchlist enable row level security;
revoke all on public.public_watchlist from public, anon, authenticated;
grant select, insert, update, delete on public.public_watchlist to service_role;

insert into public.public_watchlist
  (section, row_position, symbol, entry_price, entry_note, target, extra_targets, stop_loss, time_frame)
values
  ('long', 1, 'SAILIFE', 1755, '₹1,720–1,790', 2400, array[2900,3600,5000], 1118, '1+ years'),
  ('long', 2, 'MINDACORP', 700, '₹680–720', 912, array[1242,1498,1700], 420, '1+ years'),
  ('long', 3, 'ETERNAL', 350, '₹340–360', 498, array[600,750,900], 220, '1+ years'),
  ('mid', 1, 'KTKBANK', 346, '₹344–348', 378, array[400,430,489], 312, '1–6 months'),
  ('mid', 2, 'KFINTECH', 999, 'Only above ₹999 if the price sustains', 1050, array[1110,1188,1270], null, 'Mid Term (unspecified)');
