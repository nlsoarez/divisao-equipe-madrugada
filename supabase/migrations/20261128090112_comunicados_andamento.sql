-- Apenas o backend com chave de serviço acessa estes registros.
create table public.comunicados_config (
  singleton boolean primary key default true check (singleton),
  iniciado_em timestamptz,
  ultima_mensagem_em timestamptz,
  limites integer[] not null default array[30,60,120],
  check (array_length(limites, 1) = 3 and limites[1] > 0 and limites[1] < limites[2] and limites[2] < limites[3])
);
insert into public.comunicados_config(singleton) values (true);

create function public.comunicados_iniciar() returns timestamptz
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare marco timestamptz;
begin
  update public.comunicados_config set iniciado_em = coalesce(iniciado_em, clock_timestamp())
    where singleton returning iniciado_em into marco;
  return marco;
end $$;
revoke all on function public.comunicados_iniciar() from public, anon, authenticated;
grant execute on function public.comunicados_iniciar() to service_role;

create table public.comunicados_ativos (
  referencia text primary key,
  mensagem_em timestamptz not null,
  ativo boolean not null,
  motivo text,
  ultimo_id text not null,
  campos jsonb,
  grupos text[],
  check ((ativo and campos is not null and grupos is not null) or (not ativo and campos is null and grupos is null))
);
create table public.comunicados_eventos (
  grupo text not null,
  mensagem_id text not null,
  referencia text not null,
  mensagem_em timestamptz not null,
  primary key (grupo, mensagem_id)
);
alter table public.comunicados_config enable row level security;
alter table public.comunicados_ativos enable row level security;
alter table public.comunicados_eventos enable row level security;
revoke all on public.comunicados_config, public.comunicados_ativos, public.comunicados_eventos from public, anon, authenticated;
grant select, insert, update, delete on public.comunicados_config, public.comunicados_ativos, public.comunicados_eventos to service_role;

create function public.comunicados_aplicar(p_referencia text, p_id text, p_grupo text, p_enviado timestamptz, p_encerrado boolean, p_campos jsonb)
returns boolean language plpgsql security invoker set search_path = pg_catalog, public as $$
declare anterior public.comunicados_ativos%rowtype; marco timestamptz;
begin
  if p_referencia !~ '^(RAL|REC)-[0-9]+/[0-9]{4}$' or length(p_id) not between 1 and 256
     or p_grupo not in ('5521994003069-1485427833@g.us','557181661088-1608031441@g.us','120363421483823721@g.us','120363353923537257@g.us','5521993571609-1617804100@g.us')
     or p_enviado is null or p_enviado > clock_timestamp() + interval '1 minute' or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'evento invalido';
  end if;
  select iniciado_em into marco from public.comunicados_config where singleton;
  if marco is null or p_enviado <= marco then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_referencia, 0));
  insert into public.comunicados_eventos (grupo, mensagem_id, referencia, mensagem_em)
    values (p_grupo, p_id, p_referencia, p_enviado) on conflict do nothing;
  if not found then return false; end if;
  select * into anterior from public.comunicados_ativos where referencia = p_referencia for update;
  update public.comunicados_config set ultima_mensagem_em = greatest(coalesce(ultima_mensagem_em, p_enviado), p_enviado) where singleton;
  if anterior.referencia is not null and p_enviado <= anterior.mensagem_em then
    if anterior.ativo and not p_grupo = any(anterior.grupos) then
      update public.comunicados_ativos set grupos = array_append(grupos, p_grupo) where referencia = p_referencia;
    end if;
    return false;
  end if;
  if p_encerrado then
    insert into public.comunicados_ativos values (p_referencia,p_enviado,false,'encerrado',p_id,null,null)
      on conflict (referencia) do update set mensagem_em=excluded.mensagem_em, ativo=false, motivo='encerrado', ultimo_id=p_id, campos=null, grupos=null;
    return true;
  end if;
  if anterior.referencia is not null and not anterior.ativo and anterior.motivo = 'encerrado' then return false; end if;
  insert into public.comunicados_ativos values (p_referencia,p_enviado,true,null,p_id,jsonb_strip_nulls(p_campos),array[p_grupo])
    on conflict (referencia) do update set mensagem_em=excluded.mensagem_em, ativo=true, motivo=null, ultimo_id=p_id,
      campos=(case when comunicados_ativos.ativo then comunicados_ativos.campos else '{}'::jsonb end) || jsonb_strip_nulls(p_campos),
      grupos=(select array_agg(distinct g) from unnest(coalesce(comunicados_ativos.grupos, array[]::text[]) || array[p_grupo]) g);
  return true;
end $$;

create function public.comunicados_remover(p_referencia text)
returns boolean language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_referencia, 0));
  update public.comunicados_ativos set ativo=false, motivo='removido', mensagem_em=greatest(mensagem_em,clock_timestamp()), campos=null, grupos=null
    where referencia=p_referencia and ativo;
  return found;
end $$;
revoke all on function public.comunicados_aplicar(text,text,text,timestamptz,boolean,jsonb) from public, anon, authenticated;
revoke all on function public.comunicados_remover(text) from public, anon, authenticated;
grant execute on function public.comunicados_aplicar(text,text,text,timestamptz,boolean,jsonb) to service_role;
grant execute on function public.comunicados_remover(text) to service_role;
