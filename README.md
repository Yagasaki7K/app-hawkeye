# Hawkeye

Monitor de uptime simples para HTTP, DNS e TCP, com visual limpo inspirado no
Uppies, histórico de incidentes e alertas no Discord. Feito com Next.js (App
Router), Tailwind CSS, componentes no estilo shadcn/ui, Firebase (Firestore +
Auth) e deploy na Vercel Hobby.

## Como funciona a checagem

Não existe scheduler contínuo. A checagem é disparada pelo uso:

1. Ao abrir a página pública, o front chama `POST /api/check`, que verifica
   todos os projetos ativos e devolve o estado atualizado.
2. Enquanto a aba estiver aberta e visível, o front repete a chamada a cada 60
   segundos.
3. Um cron diário da Vercel chama `GET /api/check` com `CRON_SECRET`, só para
   garantir um registro por dia mesmo sem visitantes.

Regras:

- **3 falhas consecutivas** declaram queda. O contador fica no documento do
  projeto e persiste entre visitas. Um sucesso zera o contador.
- Queda gera um **incidente automático**, deixa o projeto vermelho e envia um
  embed no Discord.
- Quando o serviço volta, o incidente automático é **resolvido sozinho** e um
  embed verde é enviado.
- **Incidente manual nunca resolve sozinho.** Enquanto houver um incidente
  manual aberto, o projeto fica vermelho; se for marcado como manutenção, fica
  âmbar.
- Uma trava global de **30 segundos** (`meta/checkLock`) impede checagens
  repetidas: dentro da janela, a rota devolve o estado do banco sem checar nem
  escrever.
- Só são gravados: status/contador no projeto, **um resumo por dia por projeto**
  (`dailyStats`) e incidentes/atualizações. Isso mantém o uso bem abaixo da cota
  gratuita do Firestore.
- Alvos privados (localhost, IPs privados/reservados) são bloqueados, e cada
  redirecionamento HTTP é revalidado (anti-SSRF básico).

## Stack

- Next.js 15 (App Router) + React 19 + TypeScript
- Tailwind CSS + componentes shadcn-style (Radix UI)
- Firebase Auth (Google) e Firestore, com Firebase Admin SDK no servidor
- Discord webhook (embeds)
- Deploy: Vercel Hobby

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha os valores
npm run dev
```

Abra http://localhost:3000.

## Configuração do Firebase

1. **Auth → Sign-in method**: ative o provedor **Google**.
2. **Auth → Settings → Authorized domains**: inclua `localhost` e o domínio da
   Vercel.
3. **Configurações do projeto → Contas de serviço → Gerar nova chave privada**.
   Preencha `FIREBASE_ADMIN_CLIENT_EMAIL` e `FIREBASE_ADMIN_PRIVATE_KEY` (na
   Vercel, cole a chave com `\n` escapados; o código converte).
4. **Firestore**: crie o banco (modo produção) e publique as regras e índices:

   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```

   Também é possível colar `firestore.rules` no console do Firebase. O índice
   composto de `incidents` (`projectId` + `resolvedAt`) está em
   `firestore.indexes.json`; se faltar, o erro do Firestore traz o link para
   criá-lo.

5. **Primeiro admin**: faça login uma vez no site, localize o documento
   `users/<uid>` no console (crie se não existir) e defina
   `role: "admin"`, `email` e `displayName`. Não há tela de gestão de roles.

## Variáveis de ambiente

| Variável | Onde | Para quê |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_*` | front | Config web do Firebase (pública por desenho) |
| `NEXT_PUBLIC_SITE_URL` | front | Base dos links nos embeds do Discord |
| `HAWKEYE_TIMEZONE` | servidor | Fuso das barras diárias (padrão `America/Sao_Paulo`) |
| `DISCORD_WEBHOOK_URL` | servidor | Webhook dos alertas (nunca `NEXT_PUBLIC_`) |
| `CRON_SECRET` | servidor | Protege o `GET /api/check` do cron |
| `FIREBASE_ADMIN_PROJECT_ID` | servidor | Credenciais do Admin SDK |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | servidor | Credenciais do Admin SDK |
| `FIREBASE_ADMIN_PRIVATE_KEY` | servidor | Credenciais do Admin SDK (`\n` escapados) |

`.env.local` está no `.gitignore`. Nunca comite segredos.

## Deploy na Vercel

1. Importe o repositório na Vercel (framework Next.js, sem build customizado).
2. Configure todas as variáveis do `.env.example` em **Settings → Environment
   Variables** (Production e Preview).
3. O cron está declarado em `vercel.json` (`/api/check`, diário às 06:00 UTC).
   No plano Hobby ele roda uma vez ao dia, dentro da janela da hora agendada.
4. Depois do primeiro deploy, preencha `NEXT_PUBLIC_SITE_URL` com a URL final e
   faça novo deploy.
5. **Regenere o webhook do Discord** (o valor atual passou pelo chat) e troque no
   `.env`/Vercel.

## Modelo de dados (Firestore)

- `projects/{id}`: `name`, `url`, `type` (`http|dns|tcp`), `port`, `description`,
  `active`, `status` (`up|down|maintenance|waiting`), `consecutiveFailures`,
  `lastCheckedAt`, `lastStatusChangeAt`, `createdAt`, `updatedAt`.
- `incidents/{id}`: `projectId`, `title`, `description`, `impact`
  (`minor|major|critical`), `status`
  (`investigating|identified|monitoring|resolved`), `source` (`auto|manual`),
  `maintenance`, `startedAt`, `resolvedAt`, `createdBy`, `createdAt`,
  `updatedAt`.
- `incidents/{id}/updates/{updateId}`: `status`, `message`, `createdAt`,
  `createdBy`.
- `dailyStats/{projectId}_{yyyy-mm-dd}`: `projectId`, `date`, `checks`, `ups`,
  `downs`.
- `users/{uid}`: `email`, `displayName`, `role` (`admin|user`), `createdAt`.
- `meta/checkLock`: `lastCheckedAt` (trava de 30s).

## Segurança

- Regras do Firestore: leitura pública apenas de `projects`, `incidents`,
  updates e `dailyStats`; **nenhuma escrita do cliente**; `users` só o próprio
  documento; `meta` fechado.
- Toda escrita passa por rotas de API que verificam o ID token do Firebase e
  exigem `role === "admin"` no banco. Sem token válido ou role, a API responde
  401/403 mesmo chamada direto.
- O webhook e a service account existem só em variáveis de servidor.
- A checagem bloqueia alvos privados e revalida cada redirect.

## Estrutura

```
app/
  page.tsx                 # status público
  incidents/               # histórico + gestão de incidentes
  admin/                   # CRUD de projetos (admin)
  login/                   # login Google
  api/
    check/                 # POST (público, com trava) e GET (cron)
    state/                 # leitura do estado
    me/                    # uid + role
    projects/[id]/         # escrita admin
    incidents/[id]/        # escrita admin
components/                # UI e views
lib/
  monitor.ts               # motor da checagem
  check.ts                 # probes HTTP/DNS/TCP
  ssrf.ts                  # proteção anti-SSRF
  discord.ts               # embeds
  state.ts                 # estado para o front
  firebase/                # client e admin
firestore.rules
firestore.indexes.json
vercel.json
```

## Limitações conhecidas

- Sem visitante e fora do cron diário, não há checagem. Uma queda às 3h aparece
  na próxima visita ou no cron. O percentual reflete as checagens feitas, não
  monitoramento contínuo.
- 3 falhas com polling de 60s levam ~3 minutos com a página aberta; visitas
  isoladas somam no contador persistido.
- Ping ICMP não existe em serverless; TCP é o substituto.
- Login em sites monitorados, keyword no conteúdo e certificado SSL estão fora
  do escopo: é só “está no ar ou não”.
- O anti-SSRF básico valida o host e cada redirect, mas não protege contra DNS
  rebinding entre a validação e a conexão.

## Validação

Feito no ambiente de desenvolvimento:

- [x] `next build` de produção passa sem erros de tipo/lint.
- [x] `.env` fora do git; `.env.example` sem segredos.
- [x] Regras do Firestore e índice composto versionados.

Requer credenciais reais (service account) e teste manual:

- [ ] Página pública carrega sem login, mostra projetos, barras e incidentes.
- [ ] Segunda chamada em <30s não re-checa nem escreve.
- [ ] Projeto fora do ar: após 3 falhas fica vermelho, cria incidente e manda embed.
- [ ] URL volta: incidente automático resolve sozinho e manda embed de retorno.
- [ ] Incidente manual mantém o projeto vermelho mesmo com checagem OK.
- [ ] Usuário sem role admin recebe 401/403 chamando a API direto.
- [ ] Admin faz CRUD e a role editada no Firestore passa a valer sem deploy.
- [ ] Cron configurado na Vercel e protegido por `CRON_SECRET`.
