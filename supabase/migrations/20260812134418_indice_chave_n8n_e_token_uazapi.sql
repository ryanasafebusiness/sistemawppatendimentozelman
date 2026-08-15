-- `empresaDaChave()` busca a empresa pelo hash a cada chamada do n8n.
create unique index if not exists companies_n8n_key_hash_idx
  on public.companies (n8n_key_hash) where n8n_key_hash is not null;

-- Duas empresas com o mesmo token de instância receberiam as mensagens uma da
-- outra (o webhook é por instância). A checagem em `trocarInstanciaAction`
-- evita o caso normal; este índice fecha a corrida entre dois salvamentos
-- simultâneos.
create unique index if not exists app_settings_uazapi_token_unico
  on public.app_settings (value) where key = 'uazapi_token' and value is not null;
