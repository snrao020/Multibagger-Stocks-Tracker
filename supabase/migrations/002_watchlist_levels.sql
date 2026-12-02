alter table public.stocks
  alter column stop_loss drop not null,
  add column entry_note text not null default '' check (char_length(entry_note) <= 120),
  add column extra_targets numeric(14,2)[] not null default '{}' check (cardinality(extra_targets) <= 8);
