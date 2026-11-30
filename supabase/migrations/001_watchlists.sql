create type public.stock_horizon as enum ('long', 'mid', 'short');

create table public.stocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  section public.stock_horizon not null,
  row_position smallint not null check (row_position between 1 and 10),
  symbol text not null check (symbol ~ '^[A-Z0-9][A-Z0-9&-]{0,24}$'),
  entry_price numeric(14,2) not null check (entry_price > 0),
  target numeric(14,2) not null check (target > entry_price),
  stop_loss numeric(14,2) not null check (stop_loss > 0 and stop_loss < entry_price),
  time_frame text not null check (char_length(trim(time_frame)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, section, row_position)
);

create function public.set_stock_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_stock_updated_at before update on public.stocks
for each row execute function public.set_stock_updated_at();

alter table public.stocks enable row level security;
revoke all on public.stocks from anon, authenticated;
grant select, insert, update, delete on public.stocks to authenticated;
create policy own_stocks on public.stocks for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
