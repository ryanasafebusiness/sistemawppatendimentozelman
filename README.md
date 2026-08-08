# Painel Zelman System

Painel administrativo interno da Zelman System (atendente de vendas no WhatsApp).
Next.js (App Router) + Supabase (service role, apenas server-side) + webhooks n8n.

Sem autenticação — ferramenta interna de uso pessoal.

## Rodando localmente

```bash
cp .env.example .env.local   # preencha os valores
npm install
npm run dev                  # http://localhost:3000
```

## Variáveis de ambiente

| Variável | Descrição |
| --- | --- |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (**nunca** exposta ao browser) |
| `N8N_BASE_URL` | Base do n8n, sem barra no fim (ex: `https://n8n.exemplo.com`) |

Nenhuma delas tem prefixo `NEXT_PUBLIC_`, então nenhuma vai para o bundle do
cliente. Todo acesso ao banco passa por código server-side
(`src/lib/supabase.ts`, marcado com `server-only`).

## Seções

### Atendimento (`/atendimento`)
Lista conversas do WhatsApp com opções de pausar/retomar a Zelman System e assumir/devolver
o atendimento. Polling automático a cada 15 segundos.

### Produtos (`/produtos`)
CRUD completo de produtos (nome, descrição, preço, estoque, ativo/inativo).
Toda alteração dispara reindexação da busca semântica via webhook do n8n.

### Conhecimento (`/conhecimento`)
Gerencia as duas fontes de conhecimento da Zelman System:
- **Regras de negócio** — textos curtos com título (ex: política de troca, horário).
  CRUD completo com toggle ativo/inativo inline.
- **Documentos** — upload de arquivos `.txt` e `.md`. O conteúdo é extraído como
  texto puro e salvo no banco. Limitação: `.pdf` e `.docx` não são suportados ainda.

Toda alteração dispara reindexação da busca semântica via webhook do n8n.

## Estrutura

- `src/lib/env.ts` — leitura validada das env vars
- `src/lib/supabase.ts` — client Supabase server-side único (service role)
- `src/lib/reindex.ts` — `reindex('produtos' | 'conhecimento')`, dispara o
  webhook do n8n em modo best-effort (falha é logada, não quebra o CRUD)
- `src/lib/data/` — camada de dados (products, conversations, knowledge)
- `src/app/atendimento` · `src/app/produtos` · `src/app/conhecimento` — seções
