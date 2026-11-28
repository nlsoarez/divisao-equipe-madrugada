create function public.comunicados_registrar_recebimento(p_grupo text, p_enviado timestamptz)
returns boolean language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if p_grupo not in ('5521994003069-1485427833@g.us','557181661088-1608031441@g.us','120363421483823721@g.us','120363353923537257@g.us','5521993571609-1617804100@g.us') or p_enviado is null or p_enviado > clock_timestamp() + interval '1 minute' then
    raise exception 'evento invalido';
  end if;
  update public.comunicados_config set ultima_mensagem_em = greatest(coalesce(ultima_mensagem_em, p_enviado), p_enviado)
    where singleton and iniciado_em is not null and p_enviado > iniciado_em;
  return found;
end $$;
revoke all on function public.comunicados_registrar_recebimento(text,timestamptz) from public, anon, authenticated;
grant execute on function public.comunicados_registrar_recebimento(text,timestamptz) to service_role;
