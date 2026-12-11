-- =====================================================================
-- Migración: solo el DUEÑO (Leon Harari) ve saldos de clientes, pagos,
-- cargos manuales y el reporte del negocio. Los demás usuarios (admins y
-- vendedores) ya no tienen acceso a esa información.
-- Corre esto UNA VEZ en el SQL Editor.
-- =====================================================================

-- 1) Marca de dueño en el perfil.
alter table public.profiles add column if not exists es_dueno boolean not null default false;

-- 2) Nadie puede darse (o quitarse) la marca de dueño desde la app; solo
--    desde el SQL Editor (que corre como postgres, no como "authenticated").
create or replace function public.proteger_es_dueno()
returns trigger
language plpgsql
as $$
begin
  if new.es_dueno is distinct from old.es_dueno
     and current_user in ('authenticated', 'anon') then
    raise exception 'No autorizado para cambiar el dueño';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_proteger_es_dueno on public.profiles;
create trigger profiles_proteger_es_dueno
  before update on public.profiles
  for each row execute function public.proteger_es_dueno();

-- 3) Función para validar en políticas y RPCs.
create or replace function public.es_dueno()
returns boolean
language sql
security definer set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and es_dueno
  );
$$;

-- 4) Marca a Leon Harari como dueño (busca por nombre, con o sin acento).
do $$
declare
  v_cuantos int;
begin
  update public.profiles
     set es_dueno = true
   where nombre ilike any (array['%leon%harari%', '%león%harari%']);
  get diagnostics v_cuantos = row_count;
  if v_cuantos <> 1 then
    raise exception 'Se esperaba 1 perfil de Leon Harari y se encontraron %. Revisa la tabla profiles y marca el correcto a mano: update public.profiles set es_dueno = true where id = ''<uuid>'';', v_cuantos;
  end if;
end;
$$ language plpgsql;

-- 5) Pagos y cargos manuales: solo el dueño (son parte de los saldos).
drop policy if exists pagos_select on public.pagos;
drop policy if exists pagos_insert on public.pagos;
drop policy if exists pagos_delete on public.pagos;
create policy pagos_select on public.pagos
  for select to authenticated using (public.es_dueno());
create policy pagos_insert on public.pagos
  for insert to authenticated with check (public.es_dueno());
create policy pagos_delete on public.pagos
  for delete to authenticated using (public.es_dueno());

drop policy if exists cargos_manuales_select on public.cargos_manuales;
drop policy if exists cargos_manuales_insert on public.cargos_manuales;
drop policy if exists cargos_manuales_delete on public.cargos_manuales;
create policy cargos_manuales_select on public.cargos_manuales
  for select to authenticated using (public.es_dueno());
create policy cargos_manuales_insert on public.cargos_manuales
  for insert to authenticated with check (public.es_dueno());
create policy cargos_manuales_delete on public.cargos_manuales
  for delete to authenticated using (public.es_dueno());

-- 6) saldos_clientes: igual que antes, pero solo para el dueño.
create or replace function public.saldos_clientes()
returns table (
  cliente_id bigint,
  nombre text,
  total_cargos numeric,
  total_pagos numeric,
  saldo numeric
)
language plpgsql
security definer set search_path = public
stable
as $$
begin
  if not public.es_dueno() then
    raise exception 'No autorizado';
  end if;

  return query
  select
    c.id,
    c.nombre,
    coalesce(r.total_cargos, 0) + coalesce(m.total_manual, 0),
    coalesce(p.total_pagos, 0),
    coalesce(r.total_cargos, 0) + coalesce(m.total_manual, 0) - coalesce(p.total_pagos, 0)
  from public.clientes c
  left join (
    select rem.cliente_id, sum(rem.subtotal) as total_cargos
    from public.remisiones rem
    where rem.estado = 'activa'
    group by rem.cliente_id
  ) r on r.cliente_id = c.id
  left join (
    select cm.cliente_id, sum(cm.monto) as total_manual
    from public.cargos_manuales cm
    group by cm.cliente_id
  ) m on m.cliente_id = c.id
  left join (
    select pag.cliente_id, sum(pag.monto) as total_pagos
    from public.pagos pag
    group by pag.cliente_id
  ) p on p.cliente_id = c.id
  order by c.nombre;
end;
$$;

notify pgrst, 'reload schema';
