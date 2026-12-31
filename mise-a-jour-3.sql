-- MISE À JOUR 3 : erreurs signalées par le public (déjà appliquée le 1er janvier 2027).
create table if not exists public.erreurs (
  id      bigint generated always as identity primary key,
  lieu_id uuid not null references public.lieux(id) on delete cascade,
  motif   text not null check (motif in ('disparu', 'mal_place', 'nom', 'type', 'prive', 'autre')),
  detail  text check (char_length(detail) <= 500),
  traite  boolean not null default false,
  cree_le timestamptz not null default now()
);
create index if not exists erreurs_attente on public.erreurs (traite, cree_le);
create index if not exists erreurs_lieu on public.erreurs (lieu_id);
alter table public.erreurs enable row level security;
revoke all on public.erreurs from anon, authenticated;
grant insert (lieu_id, motif, detail) on public.erreurs to anon;
grant select on public.erreurs to authenticated;
grant update (traite) on public.erreurs to authenticated;
create policy "signaler une erreur" on public.erreurs for insert to anon
  with check (not traite and exists (select 1 from public.lieux l where l.id = lieu_id and l.statut = 'publie'));
create policy "moderation erreurs lecture" on public.erreurs for select to authenticated using (public.est_moderateur());
create policy "moderation erreurs" on public.erreurs for update to authenticated
  using (public.est_moderateur()) with check (public.est_moderateur());
create or replace function public.limiter_erreurs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.erreurs where lieu_id = new.lieu_id and cree_le > now() - interval '1 hour') >= 5
     or (select count(*) from public.erreurs where cree_le > now() - interval '1 hour') >= 100 then
    raise exception 'Trop de messages récents pour ce lieu';
  end if;
  return new;
end $$;
revoke all on function public.limiter_erreurs() from public, anon, authenticated;
create trigger limite_erreurs before insert on public.erreurs
  for each row execute function public.limiter_erreurs();
