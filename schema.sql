-- À coller dans Supabase > SQL Editor > New query, puis « Run ». À lancer une seule fois.

-- 1. LES LIEUX
create table public.lieux (
  id          uuid primary key default gen_random_uuid(),
  osm_ref     text unique,
  type        text not null check (type in ('toilettes', 'douche', 'point_eau')),
  nom         text check (char_length(nom) <= 120),
  latitude    double precision not null check (latitude between -21.45 and -20.80),
  longitude   double precision not null check (longitude between 55.15 and 55.90),
  acces_pmr   boolean,
  payant      boolean,
  horaires    text check (char_length(horaires) <= 200),
  precisions  text check (char_length(precisions) <= 300),
  statut      text not null default 'en_attente' check (statut in ('en_attente', 'publie', 'refuse')),
  cree_le     timestamptz not null default now()
);

-- 2. LES SIGNALEMENTS
create table public.signalements (
  id          bigint generated always as identity primary key,
  lieu_id     uuid not null references public.lieux(id) on delete cascade,
  etat        text not null check (etat in ('ok', 'probleme', 'hors_service')),
  proprete    smallint check (proprete between 1 and 3),   -- 1 sale, 2 moyen, 3 propre
  eau         boolean,
  papier      boolean,
  savon       boolean,
  pmr         boolean,
  commentaire text check (char_length(commentaire) <= 500), -- lu par l'association, jamais public
  masque      boolean not null default false,               -- mettre à true pour masquer un abus
  cree_le     timestamptz not null default now()
);
create index signalements_lieu_date on public.signalements (lieu_id, cree_le desc);

-- 3. SÉCURITÉ : le public ne lit que le publié et ne peut ni modifier ni supprimer
alter table public.lieux enable row level security;
alter table public.signalements enable row level security;

revoke all on public.lieux, public.signalements from anon, authenticated;
grant select on public.lieux to anon;
grant insert (type, nom, latitude, longitude, acces_pmr, precisions) on public.lieux to anon;
grant select (id, lieu_id, etat, proprete, eau, papier, savon, pmr, masque, cree_le) on public.signalements to anon;
grant insert (lieu_id, etat, proprete, eau, papier, savon, pmr, commentaire) on public.signalements to anon;

create policy "lire les lieux publies" on public.lieux
  for select to anon using (statut = 'publie');
create policy "proposer un lieu" on public.lieux
  for insert to anon with check (statut = 'en_attente');
create policy "lire les signalements" on public.signalements
  for select to anon using (not masque);
create policy "signaler un lieu publie" on public.signalements
  for insert to anon with check (
    exists (select 1 from public.lieux l where l.id = lieu_id and l.statut = 'publie')
  );

-- 4. LIMITES ANTI-ABUS
create function public.limiter_signalements() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.signalements
      where lieu_id = new.lieu_id and cree_le > now() - interval '10 minutes') >= 5 then
    raise exception 'Trop de signalements récents pour ce lieu';
  end if;
  return new;
end $$;
create trigger limite_signalements before insert on public.signalements
  for each row execute function public.limiter_signalements();

create function public.limiter_propositions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.statut = 'en_attente' and
     (select count(*) from public.lieux
      where statut = 'en_attente' and cree_le > now() - interval '1 hour') >= 60 then
    raise exception 'Trop de propositions récentes';
  end if;
  return new;
end $$;
create trigger limite_propositions before insert on public.lieux
  for each row execute function public.limiter_propositions();

-- 5. DERNIER ÉTAT DE CHAQUE LIEU (utilisé par la carte)
create view public.dernier_etat with (security_invoker = true) as
  select distinct on (lieu_id) lieu_id, etat, proprete, eau, papier, savon, pmr, cree_le
  from public.signalements
  where not masque
  order by lieu_id, cree_le desc;
revoke all on public.dernier_etat from anon, authenticated;
grant select on public.dernier_etat to anon;
