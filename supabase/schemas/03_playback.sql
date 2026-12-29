-- Reprodução protegida (porteiro mox-play). Tabelas só acessíveis pelo servidor (service role).
create table if not exists public.mox_titles (
  id text primary key,
  title text not null,
  license text not null,
  attribution text,
  source_url text not null check (source_url ~ '^https://'),
  created_at timestamptz not null default now()
);
create table if not exists public.mox_streams (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  title_id text references public.mox_titles(id) on delete set null,
  last_seen timestamptz not null default now(),
  primary key (user_id, device_id)
);
create index if not exists mox_streams_user_seen on public.mox_streams (user_id, last_seen desc);
alter table public.mox_titles enable row level security;
alter table public.mox_streams enable row level security;
revoke all on public.mox_titles, public.mox_streams from anon, authenticated;

insert into public.mox_titles (id, title, license, attribution, source_url) values
 ('teste-de-video', 'teste de video', 'CC BY 3.0', 'Big Buck Bunny © Blender Foundation | peach.blender.org',
  'https://download.blender.org/peach/bigbuckbunny_movies/BigBuckBunny_320x180.mp4')
on conflict (id) do nothing;

-- Classificação indicativa por título (L, 10, 12, 14, 16, 18).
alter table public.mox_titles add column if not exists rating text not null default 'L' check (rating in ('L','10','12','14','16','18'));
update public.mox_titles set source_url = 'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4' where id = 'teste-de-video';

-- Títulos de demonstração (dados reais; fontes livres CC BY 3.0 da Blender Foundation).
insert into public.mox_titles (id, title, license, attribution, source_url, rating) values
 ('teste-de-video', 'teste de video', 'CC BY 3.0', 'Tears of Steel © Blender Foundation | CC BY 3.0 | mango.blender.org', 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8', '12'),
 ('teste-mp4', 'teste de video (MP4 simples)', 'CC BY 3.0', 'Big Buck Bunny © Blender Foundation | CC BY 3.0 | peach.blender.org', 'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4', 'L')
on conflict (id) do update set title = excluded.title, attribution = excluded.attribution, source_url = excluded.source_url, rating = excluded.rating;
