-- Assinaturas MOX. Os clientes só LEEM os próprios registros; quem escreve é a função mox-payments (service role).
create table if not exists public.mox_payment_orders (
 order_nsu text primary key check (length(order_nsu) between 8 and 80),
 user_id uuid not null references auth.users(id) on delete cascade,
 plan_id text not null check (plan_id in ('essencial','premium','familia')),
 billing text not null check (billing in ('monthly','annual')),
 amount_cents integer not null check (amount_cents > 0),
 status text not null default 'pending' check (status in ('pending','paid')),
 transaction_nsu text,
 created_at timestamptz not null default now(),
 paid_at timestamptz
);
create index if not exists mox_payment_orders_user_idx on public.mox_payment_orders(user_id);
create table if not exists public.mox_subscriptions (
 user_id uuid primary key references auth.users(id) on delete cascade,
 plan_id text not null check (plan_id in ('essencial','premium','familia')),
 billing text not null check (billing in ('monthly','annual')),
 expires_at timestamptz not null,
 updated_at timestamptz not null default now()
);
alter table public.mox_payment_orders enable row level security;
alter table public.mox_subscriptions enable row level security;
drop policy if exists "mox_orders_select_own" on public.mox_payment_orders;
create policy "mox_orders_select_own" on public.mox_payment_orders for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "mox_subscriptions_select_own" on public.mox_subscriptions;
create policy "mox_subscriptions_select_own" on public.mox_subscriptions for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.mox_payment_orders, public.mox_subscriptions from anon, authenticated;
