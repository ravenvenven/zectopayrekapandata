create table if not exists public.zecto_store (
 id int primary key check(id=1), rev bigint not null, payload jsonb not null
);
alter table public.zecto_store enable row level security;
revoke all on public.zecto_store from anon, authenticated, public;
grant select,insert,update on public.zecto_store to service_role;
