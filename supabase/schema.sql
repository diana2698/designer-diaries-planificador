-- Pega todo esto en Supabase: SQL Editor -> New query -> Run.
-- Crea la tabla de tus datos, sus reglas de privacidad y el espacio para las láminas.

create table if not exists public.docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  col text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, col, id)
);

alter table public.docs enable row level security;

drop policy if exists "docs: ver los propios" on public.docs;
drop policy if exists "docs: crear los propios" on public.docs;
drop policy if exists "docs: editar los propios" on public.docs;
drop policy if exists "docs: borrar los propios" on public.docs;
create policy "docs: ver los propios" on public.docs for select to authenticated using (auth.uid() = user_id);
create policy "docs: crear los propios" on public.docs for insert to authenticated with check (auth.uid() = user_id);
create policy "docs: editar los propios" on public.docs for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "docs: borrar los propios" on public.docs for delete to authenticated using (auth.uid() = user_id);

-- Para que los cambios lleguen al instante a tus otros dispositivos.
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- Láminas (imágenes), privadas: cada quien solo ve su carpeta.
insert into storage.buckets (id, name, public) values ('laminas', 'laminas', false)
on conflict (id) do nothing;

drop policy if exists "laminas: ver las propias" on storage.objects;
drop policy if exists "laminas: subir las propias" on storage.objects;
drop policy if exists "laminas: cambiar las propias" on storage.objects;
drop policy if exists "laminas: borrar las propias" on storage.objects;
create policy "laminas: ver las propias" on storage.objects for select to authenticated
  using (bucket_id = 'laminas' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "laminas: subir las propias" on storage.objects for insert to authenticated
  with check (bucket_id = 'laminas' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "laminas: cambiar las propias" on storage.objects for update to authenticated
  using (bucket_id = 'laminas' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "laminas: borrar las propias" on storage.objects for delete to authenticated
  using (bucket_id = 'laminas' and (storage.foldername(name))[1] = auth.uid()::text);
