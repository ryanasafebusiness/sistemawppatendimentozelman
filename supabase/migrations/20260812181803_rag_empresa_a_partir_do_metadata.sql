-- Corrige a direção do espelhamento.
--
-- O nó `vectorStoreSupabase` do n8n, em modo insert, escreve APENAS content,
-- metadata e embedding — não existe como ele preencher a coluna `company_id`.
-- O que ele consegue é pôr o id dentro do metadata (o document loader já faz
-- isso com name/price/stock).
--
-- Então: o metadata é a porta de entrada, e o trigger promove o valor para a
-- coluna. Como é BEFORE INSERT, ele roda antes da checagem de NOT NULL — dá
-- para preencher a coluna a partir do jsonb.
--
-- Sem `company_id` em nenhum dos dois, o INSERT falha no NOT NULL. É o que se
-- quer: embedding sem dono não pode existir, e falhar barulhento na indexação
-- é muito melhor do que uma linha órfã que depois some das buscas sem
-- explicação.
create or replace function public.espelhar_empresa_no_metadata()
returns trigger
language plpgsql
as $$
begin
  if new.company_id is null then
    new.company_id := nullif(new.metadata->>'company_id', '')::uuid;
  end if;

  -- Mantém os dois lados iguais, com a coluna como fonte da verdade.
  new.metadata := coalesce(new.metadata, '{}'::jsonb)
    || jsonb_build_object('company_id', new.company_id::text);
  return new;
end;
$$;
