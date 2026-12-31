-- MISE À JOUR 2 : questions modifiables, photos, modération.
-- À coller dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans danger.
-- Avant : créez l'utilisateur modérateur dans Authentication > Users (voir README).

-- 1. RÉPONSES LIBREMENT CONFIGURABLES
alter table public.signalements add column if not exists reponses jsonb not null default '{}'::jsonb
  check (jsonb_typeof(reponses) = 'object' and octet_length(reponses::text) <= 3000);
alter table public.signalements add column if not exists prive jsonb not null default '{}'::jsonb   -- réponses libres, non publiques
  check (jsonb_typeof(prive) = 'object' and octet_length(prive::text) <= 6000);

-- Reprise des signalements déjà reçus
update public.signalements set reponses = jsonb_strip_nulls(jsonb_build_object(
  'proprete', case proprete when 3 then 'Propre' when 2 then 'Moyen' when 1 then 'Sale' end,
  'eau',    case eau    when true then 'Oui' when false then 'Non' end,
  'papier', case papier when true then 'Oui' when false then 'Non' end,
  'savon',  case savon  when true then 'Oui' when false then 'Non' end,
  'pmr',    case pmr    when true then 'Oui' when false then 'Non' end))
where reponses = '{}'::jsonb;

grant select (reponses) on public.signalements to anon;
grant insert (reponses, prive) on public.signalements to anon;
grant insert (id) on public.lieux to anon;

create or replace view public.dernier_etat with (security_invoker = true) as
  select distinct on (lieu_id) lieu_id, etat, proprete, eau, papier, savon, pmr, cree_le, reponses
  from public.signalements
  where not masque
  order by lieu_id, cree_le desc;

-- 2. MODÉRATEURS
create table if not exists public.moderateurs (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.moderateurs enable row level security;
revoke all on public.moderateurs from anon, authenticated;

create or replace function public.est_moderateur() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moderateurs where user_id = (select auth.uid()))
$$;
revoke all on function public.est_moderateur() from public, anon;
grant execute on function public.est_moderateur() to authenticated;

grant select on public.lieux, public.signalements to authenticated;
grant update (statut, nom, type, acces_pmr, precisions) on public.lieux to authenticated;
grant update (masque) on public.signalements to authenticated;

drop policy if exists "moderation lieux lecture" on public.lieux;
create policy "moderation lieux lecture" on public.lieux for select to authenticated using (public.est_moderateur());
drop policy if exists "moderation lieux" on public.lieux;
create policy "moderation lieux" on public.lieux for update to authenticated
  using (public.est_moderateur()) with check (public.est_moderateur());
drop policy if exists "moderation signalements lecture" on public.signalements;
create policy "moderation signalements lecture" on public.signalements for select to authenticated using (public.est_moderateur());
drop policy if exists "moderation signalements" on public.signalements;
create policy "moderation signalements" on public.signalements for update to authenticated
  using (public.est_moderateur()) with check (public.est_moderateur());

-- 3. PHOTOS : invisibles du public tant qu'elles ne sont pas validées
create table if not exists public.photos (
  id      bigint generated always as identity primary key,
  lieu_id uuid not null references public.lieux(id) on delete cascade,
  chemin  text not null unique check (chemin ~ '^[0-9a-f-]{36}\.jpg$'),
  statut  text not null default 'en_attente' check (statut in ('en_attente', 'publie', 'refuse')),
  cree_le timestamptz not null default now()
);
create index if not exists photos_lieu on public.photos (lieu_id, statut);
alter table public.photos enable row level security;
revoke all on public.photos from anon, authenticated;
grant select on public.photos to anon, authenticated;
grant insert (lieu_id, chemin) on public.photos to anon;
grant update (statut) on public.photos to authenticated;

drop policy if exists "lire les photos publiees" on public.photos;
create policy "lire les photos publiees" on public.photos for select to anon using (statut = 'publie');
drop policy if exists "proposer une photo" on public.photos;
create policy "proposer une photo" on public.photos for insert to anon with check (statut = 'en_attente');
drop policy if exists "moderation photos lecture" on public.photos;
create policy "moderation photos lecture" on public.photos for select to authenticated using (public.est_moderateur());
drop policy if exists "moderation photos" on public.photos;
create policy "moderation photos" on public.photos for update to authenticated
  using (public.est_moderateur()) with check (public.est_moderateur());

-- Espace de stockage privé : images JPEG de 1 Mo maximum
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- Limite anti-abus : 60 photos par heure au total
create or replace function public.photo_autorisee(nom text) returns boolean
language sql stable security definer set search_path = '' as $$
  select nom ~ '^[0-9a-f-]{36}\.jpg$'
     and (select count(*) from storage.objects
          where bucket_id = 'photos' and created_at > now() - interval '1 hour') < 60
$$;
revoke all on function public.photo_autorisee(text) from public;
grant execute on function public.photo_autorisee(text) to anon;

drop policy if exists "photos envoi public" on storage.objects;
create policy "photos envoi public" on storage.objects for insert to anon
  with check (bucket_id = 'photos' and public.photo_autorisee(name));
drop policy if exists "photos lecture publiees" on storage.objects;
create policy "photos lecture publiees" on storage.objects for select to anon
  using (bucket_id = 'photos' and exists (select 1 from public.photos p where p.chemin = name and p.statut = 'publie'));
drop policy if exists "photos lecture moderation" on storage.objects;
create policy "photos lecture moderation" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.est_moderateur());
drop policy if exists "photos suppression moderation" on storage.objects;
create policy "photos suppression moderation" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.est_moderateur());

-- 4. DÉSIGNER LE MODÉRATEUR (changez l'e-mail si vous en avez utilisé un autre)
insert into public.moderateurs (user_id)
  select id from auth.users where email = 'contact.sillages@gmail.com'
  on conflict do nothing;

notify pgrst, 'reload schema';

-- Doit afficher 1 : le modérateur est bien enregistré.
select count(*) as moderateurs from public.moderateurs;
