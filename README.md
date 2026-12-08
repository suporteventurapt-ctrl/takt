# Takt — PWA de gestão de equipa

> Menos ruído. Mais tática.

React 18 + Vite + Tailwind v4 + Supabase (Auth, Postgres com RLS, Storage, Realtime).

## Arranque

1. Criar projeto em https://supabase.com e aplicar as migrações de `supabase/migrations/` (por ordem) — automaticamente via GitHub Actions (ver abaixo) ou `npx supabase db push --remote`.
2. `cp .env.example .env` e preencher `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (Settings → API).
3. Supabase → Authentication → URL Configuration: pôr o domínio da app em **Site URL** e `https://SEU-DOMINIO/**` (e `http://localhost:5173/**`) em **Redirect URLs**.
4. `npm install` · `npm run dev`

Ícones PWA: `npm run icons` regenera `public/*.png` e `icon.svg` a partir de `scripts/icons.mjs`.

**Recuperação de palavra-passe:** o link do e-mail aponta para `/redefinir-palavra-passe` (coberto pelo wildcard `/**` nas Redirect URLs). Os textos dos e-mails editam-se em Authentication → Email Templates.

## Modelo de dados

| Tabela | Notas |
|---|---|
| `profiles` | criado por trigger no registo (`full_name` vem do sign-up) |
| `teams` | `invite_code` de 8 caracteres, gerado no servidor |
| `team_members` | `role` admin/player, `position`, `shirt_number` (único por equipa) |

Criar/entrar em equipas só via RPC (`create_team`, `join_team`, `regenerate_invite_code`) — não há `INSERT` direto.

## Segurança (RLS)

- Equipas, plantel e perfis só visíveis a quem partilha equipa.
- Só admins editam equipa/plantel; admin remove jogadores; cada um pode sair.
- Privilégios por coluna: não é possível mudar `team_id`, `user_id`, `invite_code` diretamente.
- Trigger impede que uma equipa fique sem admin.
- Storage: `crests/{team_id}/` escrita só por admins; `avatars/{user_id}/` só pelo próprio. Buckets públicos para leitura por URL (SVG bloqueado).

## Deploy

Qualquer host estático com fallback SPA (todas as rotas → `index.html`), p. ex. Vercel, Netlify ou Cloudflare Pages.

## Migrações e CI

As migrações seguem o formato da Supabase CLI (`<timestamp>_<nome>.sql`) e correm por ordem:

| Ficheiro | Conteúdo |
|---|---|
| `20261208000100_init.sql` | perfis, equipas, plantel, convites, RLS, Storage |
| `20261208000200_posicoes_pt.sql` | posições PT-PT (idempotente) |
| `20261208000300_events.sql` | eventos, presenças, recorrência |
| `20261208000400_lineups.sql` | convocatória e escalação |
| `20261208000500_social_stats.sql` | Vestiário (feed) e Stats |

Novas migrações: `npx supabase migration new <nome>`.

`.github/workflows/deploy-db.yml` faz `link` + `db push --remote` em cada push para `main` que altere `supabase/migrations/**` (ou à mão em Actions → *Deploy DB* → *Run workflow*). Secrets necessários: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_ID`, `SUPABASE_DB_PASSWORD`.

## Deploy (Vercel · https://taktplay.com)

- Raiz do projeto = raiz do repositório; framework Vite, build `npm run build`, output `dist` (definido em `vercel.json`).
- `vercel.json`: rewrite SPA para `/index.html` (ficheiros reais têm prioridade), `/assets/*` imutável, `index.html`/`sw.js` sem cache.
- Variáveis de ambiente (Production + Preview): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (chave **publishable**, nunca a secret).
- Supabase → Authentication → URL Configuration: Site URL `https://taktplay.com`; Redirect URLs `https://taktplay.com/**` (+ `http://localhost:5173/**` para dev).
