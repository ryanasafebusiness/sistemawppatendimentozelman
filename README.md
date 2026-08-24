# Painel Zelman System

Painel administrativo da Zelman System — a operação de vendas por WhatsApp
atendida pela **Layla**, o agente de IA que roda no n8n.

Next.js 16 (App Router) + Supabase (service role, apenas server-side) + UazAPI
(WhatsApp) + n8n (Layla e reindexação do RAG).

## Rodando localmente

```bash
cp .env.example .env.local   # preencha os valores
npm install
npm run dev                  # http://localhost:3000
```

Scripts: `npm run lint`, `npm run typecheck`, `npm run build`.
Não há testes automatizados (`npm test` falha de propósito, para não dar a
impressão de que existe cobertura). O CI (`.github/workflows/ci.yml`) roda
lint, tipos e build em todo push e pull request.

## Autenticação

O painel **é autenticado**. O modelo tem três camadas:

1. **Supabase Auth com e-mail/senha.** A tela de login é `/login`
   (`src/app/login/`). Não há cadastro pelo painel — os usuários são criados
   direto no Supabase.
2. **Proxy (middleware), em `src/proxy.ts`.** Roda antes de tudo e redireciona
   para `/login` quem não tem sessão válida. Só ficam de fora as rotas de
   `PUBLICAS`: `/login`, `/auth`, `/api/n8n/*`, `/api/health` e
   `/manifest.webmanifest`. A validação usa
   `supabase.auth.getUser()` — que confere o token no servidor do Supabase — e
   nunca `getSession()`, que confiaria no cookie sem verificar.
3. **Segunda tranca em cada Server Action**, via `semSessao()`
   (`src/lib/auth/guard.ts`). Uma Server Action é um endpoint POST como outro
   qualquer: se o matcher do proxy mudar, as actions ficariam abertas sem
   ninguém perceber. Por isso cada uma checa a sessão de novo.

`/api/n8n/*` está fora do proxy porque **quem chama é máquina, não usuário**:
o workflow da Layla não tem cookie de sessão. A autenticação dessas rotas é o
header `x-api-key`, comparado com `N8N_API_SECRET` em tempo constante
(`src/lib/n8n-auth.ts`). `/api/health` é público de propósito, para um monitor
externo alcançá-lo sem cookie.

A **service role key nunca vai para o browser**: `src/lib/supabase.ts` é
marcado com `server-only`, e a variável não tem prefixo `NEXT_PUBLIC_`. As
únicas chaves que chegam ao cliente são as `NEXT_PUBLIC_SUPABASE_*`
(`src/lib/auth/public-env.ts`), que são públicas por natureza e só dão o que a
RLS permitir.

## Variáveis de ambiente

Referência canônica: `.env.example`. Todas são lidas em runtime.

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `SUPABASE_URL` | sim | URL do projeto Supabase (acesso server-side) |
| `SUPABASE_SERVICE_ROLE_KEY` | sim | Service role key — **nunca** exposta ao browser |
| `NEXT_PUBLIC_SUPABASE_URL` | sim | URL do Supabase para o fluxo de login (browser + proxy) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | Chave pública do Supabase, usada no login |
| `N8N_BASE_URL` | sim | Base do n8n, sem barra no fim (ex: `https://n8n.exemplo.com`) |
| `N8N_API_SECRET` | sim | Segredo do header `x-api-key` das rotas `/api/n8n/*` |
| `UAZAPI_BASE_URL` | não | Servidor UazAPI — **valor inicial apenas**; o que vale é o gravado na aba Conexão (`app_settings`), trocável pela interface sem redeploy |
| `UAZAPI_ADMIN_TOKEN` | não | Permite listar as instâncias da conta para você escolher qual conectar, na aba Conexão. Sem ele a tela cai no modo manual (colar o token da instância) |
| `N8N_REINDEX_PRODUTOS_PATH` | não | Sobrescreve o path do webhook de reindexação de produtos |
| `N8N_REINDEX_CONHECIMENTO_PATH` | não | Idem, para conhecimento |

`src/lib/env.ts` expõe as obrigatórias como *getters* que lançam quando a
variável falta — o erro aparece na primeira requisição que precisar dela, não
no boot nem no build.

## Modelo de integração

Quatro peças, e importa quem inicia cada chamada:

```
Painel (Next.js) ──> UazAPI ──> WhatsApp        chats, mensagens, envio, QR/conexão
Painel           ──> Supabase                   leitura/escrita direta (service role)
Painel           ──> n8n (webhook)              reindexação do RAG
n8n / Layla      ──> Painel (/api/n8n/*)        x-api-key, sem sessão
n8n / Layla      ──> Supabase                   RAG (busca semântica) — fora deste repo
```

- **Painel → UazAPI** (`src/lib/uazapi/client.ts`): dois modos de autenticação,
  header `token` para agir dentro da instância e `admintoken` para gerenciar
  instâncias. O painel opera exatamente a instância do token ativo.
- **Painel → n8n** (`src/lib/reindex.ts`): toda alteração em produtos ou
  conhecimento dispara o webhook de reindexação, com retry e timeout curto. É
  best-effort — nunca lança, e o resultado da última tentativa fica gravado em
  `app_settings` para a UI mostrar que o RAG está desatualizado.
- **n8n/Layla → Painel** (`src/app/api/n8n/`): chamadas de máquina,
  autenticadas por `x-api-key` (não por sessão):
  - `GET|POST /api/n8n/pausa` — lê/grava o pause de uma conversa.
  - `POST /api/n8n/atendente` — a Layla marca que a conversa precisa de humano
    (e pausa a si mesma junto).
  - `POST /api/n8n/comprovante` — passo automático do fluxo: guarda a última
    imagem recebida do contato.
  - `POST /api/n8n/pedidos` — registra o pedido quando o cliente manda o ID da
    compra do frete. Sem validação de valor: a conferência é humana.
  - `GET /api/n8n/config` — chave PIX e link de frete, para a Layla usar na
    conversa sem que estejam no prompt.
- **`/api/conversations`** é do próprio painel (polling do front) e exige
  sessão, ao contrário das de cima.
- O prompt e a lógica da Layla vivem no n8n, **não neste repositório**.

## Seções

Definidas em `src/lib/nav.ts`.

### Atendimento (`/atendimento`)
Lista as conversas do WhatsApp, com pausar/retomar a Layla e assumir/devolver o
atendimento, além do painel da conversa (histórico, mídias e envio de mensagem).
Polling automático.

### Pedidos (`/pedidos`)
Pedidos registrados pela Layla: nome do cliente, produto, comprovante do PIX e
ID da compra do frete na Shopee. Não há validação automática de valor — a tela
existe justamente para a conferência humana do comprovante.

### Produtos (`/produtos`)
CRUD de produtos (nome, descrição, preço, estoque, ativo/inativo). Toda
alteração dispara reindexação da busca semântica via webhook do n8n.

### Conhecimento (`/conhecimento`)
As duas fontes de conhecimento da Layla:
- **Regras de negócio** — textos curtos com título (política de troca, horário
  etc.), com CRUD e toggle ativo/inativo inline.
- **Documentos** — upload de `.txt` e `.md`, extraídos como texto puro. `.pdf` e
  `.docx` ainda não são suportados.

Toda alteração dispara reindexação da busca semântica.

### Conexão (`/conexao`)
Escolha do **servidor** UazAPI e de qual WhatsApp o painel opera.

O servidor é editável na tela: dá para apontar o painel para outro provedor sem
redeploy. Trocar o servidor solta a instância conectada de propósito — o token
de uma instância só vale dentro do servidor que a hospeda.

**Nenhuma instância vem pré-configurada** — com admin token a tela lista as
instâncias da conta e você conecta clicando; sem ele, cola o token da
instância.

O painel opera **uma instância por vez**: ao escolher uma, a Layla é ligada
nela e **desligada em todas as outras** da conta. Isso importa porque o webhook
é por instância e não segue o número — antes, trocar de instância só ligava a
nova e a antiga seguia mandando mensagem para a Layla, fazendo dois WhatsApps
alimentarem o mesmo workflow. "Soltar instância" desconecta e desliga a Layla
junto.

Também conecta via QR code, reconsultado enquanto a tela está aberta porque o
QR expira rápido.

### Configurações (`/configuracoes`)
Chave PIX e link de frete que a Layla usa na conversa. Ficam em `app_settings`,
lidos pelo n8n via `GET /api/n8n/config` — então mudam sem editar o workflow.

## Banco de dados

O schema, as tabelas e as funções de RAG estão documentados em
[`supabase/README.md`](supabase/README.md); as migrations em
`supabase/migrations/`.

## Estrutura

- `src/proxy.ts` — middleware de sessão (ver Autenticação)
- `src/lib/env.ts` — leitura validada das env vars server-side
- `src/lib/auth/` — `public-env.ts` (chaves públicas), `server.ts`
  (`currentUser()`), `guard.ts` (`semSessao()`)
- `src/lib/supabase.ts` — client Supabase server-side único (service role)
- `src/lib/n8n-auth.ts` — validação do `x-api-key` das rotas `/api/n8n/*`
- `src/lib/reindex.ts` — dispara o webhook de reindexação do n8n, com retry, e
  registra o status da última tentativa
- `src/lib/uazapi/client.ts` — client da UazAPI (WhatsApp)
- `src/lib/data/` — camada de dados (products, conversations, knowledge,
  orders, settings, atendimento)
- `src/lib/nav.ts` — as seções do menu
- `src/app/<seção>/` — uma pasta por seção, com `page.tsx` (server) +
  `*-client.tsx` (client) + `actions.ts` (Server Actions)
- `src/app/api/` — rotas HTTP: `n8n/` (x-api-key), `conversations` (sessão),
  `health` (público)
