<img width="2400" height="1350" alt="La pagina dei prezzi del template in tema scuro, in una finestra del browser inclinata" src="media/hero.jpg" />

<br />
<p align="center">
    <h1>sveltekit-cf-template</h1>
    <b>Un template SaaS pronto per la produzione, con SvelteKit su Cloudflare Workers. Autenticazione, organizzazioni, pagamenti, email e test sono già fatti come si deve; il resto lo costruisce un agente IA, nel posto giusto.</b>
    <br />
    <br />
</p>

[English](README.md) | Italiano

sveltekit-cf-template è la parte di un SaaS difficile da fare bene e noiosa da rifare ogni volta: un vero confine di autenticazione, organizzazioni con permessi basati sui ruoli, pagamenti tramite Merchant of Record con webhook idempotenti, rate limiting a più livelli, email transazionali, analytics subordinate al consenso, test che girano nel vero runtime di Workers e una CI con deploy controllati.

È anche un progetto che un agente IA può guidare. Il codice è esagonale (casi d'uso in `packages/core`, adapter in `apps/web`) con i confini imposti da dependency-cruiser, [AGENTS.md](AGENTS.md) fissa le invarianti, `docs/` spiega ogni sottosistema e registra ogni decisione, e le skill in `.agents/skills/` accompagnano l'agente nella configurazione, nelle nuove funzionalità e nei cambi di prezzo, chiedendo a te ogni volta che una decisione spetta davvero a te.

Inizia un nuovo progetto con [**Use this template**](https://github.com/lowsbarrel/sveltekit-cf-template/generate) su GitHub.

Indice:

- [Funzionalità](#funzionalità)
- [Primi passi](#primi-passi)
  - [Rendilo tuo](#rendilo-tuo)
  - [Sviluppare con un agente IA](#sviluppare-con-un-agente-ia)
  - [Comandi](#comandi)
  - [Deploy](#deploy)
- [Architettura](#architettura)
- [Documentazione](#documentazione)
- [Contribuire](#contribuire)
- [Sicurezza](#sicurezza)
- [Licenza](#licenza)

## Funzionalità

- **Account** - Email e password, magic link, Google OAuth, autenticazione a due fattori (TOTP) e passkey, verifica dell'email, rifiuto delle password violate e un'area impostazioni per profilo, avatar, sessioni ed eliminazione dell'account.

- **Organizzazioni** - Team con ruoli e permessi tipizzati controllati nei servizi, inviti con un flusso di accettazione pubblico, un selettore di organizzazione e un onboarding al primo accesso.

- **Multi-tenancy** - Ogni query legata a un'organizzazione è isolata nel livello dei servizi, con una protezione aggiuntiva facoltativa tramite row-level security di Postgres.

- **Pagamenti** - Creem come Merchant of Record, che versa IVA e imposte sulle vendite al posto tuo. Piani gratuiti e a pagamento, prove gratuite, acquisti a vita una tantum, quote per piano e webhook idempotenti verificati con HMAC.

- **Notifiche** - Notifiche in-app in tempo reale via SSE: una casella persistente, toast e segnali di aggiornamento.

- **Email** - Cloudflare Email Service con template traducibili per ogni flusso di autenticazione, una newsletter con doppio opt-in e, finché non la configuri, la scrittura nel log al posto dell'invio.

- **Marketing e contenuti** - Pagine iniziale, prezzi e legali prerenderizzate e un blog in Markdown, servite come asset statici con URL canonici, Open Graph, JSON-LD e sitemap.

- **Analytics** - PostHog, caricato solo dopo che il visitatore accetta il banner del consenso, più eventi lato server di prima parte.

- **Lavoro in background** - Cron, code e Workflow durevoli già predisposti, con uno schema per mostrare l'avanzamento in diretta via SSE.

- **Rilasci sicuri** - Worker Preview per ogni PR, feature flag con rilascio graduale, rollback per versione, backup notturni cifrati fuori dal provider e una cancellazione dell'account che sopravvive a un ripristino.

- **Test e CI** - Test dei casi d'uso nel runtime di Workers su un Postgres reale, test puri del dominio, test dei componenti in Chromium, test end-to-end con Playwright, hook git tramite lefthook e uno smoke test dopo ogni deploy.

- **Protezioni** - oxlint con regole basate sui tipi, dependency-cruiser per i confini dell'esagono, knip per il codice morto, jscpd per i duplicati, sherif per i manifest del workspace e un unico runner per le regole del repository.

## Primi passi

Servono [mise](https://mise.jdx.dev) (installa la versione fissata di Bun; non serve altro runtime) e Docker per il database locale. Un account Cloudflare serve solo per il deploy.

```bash
git clone https://github.com/lowsbarrel/sveltekit-cf-template.git my-app
cd my-app
mise install
bun install
bun run db:up
bun run db:migrate
bun run dev
```

L'app gira su `http://localhost:5173`. Il primo `bun run dev` crea `.dev.vars` a partire da `.dev.vars.example`, che imposta `EMAIL_DEBUG=true`: magic link ed email di verifica finiscono nel log invece di essere inviati.

È un workspace Bun: l'app SvelteKit sta in `apps/web`, i casi d'uso in `packages/core` e ogni comando si esegue dalla radice del repository.

### Rendilo tuo

Prima che la CI passi sulla tua copia vanno sostituiti due segnaposto:

1. **`sveltekit-cf-template`**, il token di identità, ovunque compaia in `package.json`, `apps/web/wrangler.jsonc` e `apps/web/src/` (il nome del sito in `site.ts`, il cookie del consenso, i post di esempio del blog). La CI lo cerca senza distinguere maiuscole e minuscole.
2. **`__HYPERDRIVE_ID__`** in `apps/web/wrangler.jsonc`, dopo aver creato la configurazione Hyperdrive.

La CI fallisce finché resta un segnaposto `__..._ID__` in `package.json`, `apps/web/wrangler.jsonc` o `apps/web/src/`, quindi vale anche per **`__PREVIEW_HYPERDRIVE_ID__`** nel blocco `previews` (puntalo a una configurazione Hyperdrive per le anteprime) e per gli id `HYPERDRIVE_CACHED` / `KV` commentati: riempili o eliminali.

La funzionalità `todos` è un esempio completo dell'architettura (schema, repository, caso d'uso limitato all'attore, pagina protetta). Copiane la forma, poi eliminala. Il resto è in [docs/guides/setup.md](docs/guides/setup.md).

### Sviluppare con un agente IA

Le skill stanno in `.agents/skills/` e seguono il formato Agent Skills. Negli agenti che supportano i comandi slash, digita `/` e il nome:

| Skill              | Cosa fa                                                                                                                                                                                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup`            | Ti intervista sul prodotto, applica le risposte al codice e scrive una checklist personale con gli account da creare, i piani a pagamento che ti servono davvero (quasi tutti partono gratis) e i comandi da eseguire                                                         |
| `add-feature`      | Costruisce una funzionalità da cima a fondo: modello del database, servizio con autorizzazione, rate limit, validazione, interfaccia, testi tradotti e test, nel posto previsto dall'architettura. Sulle vere decisioni di prodotto chiede a te invece di tirare a indovinare |
| `add-plan`         | Aggiunge o modifica piani, limiti, prove gratuite e regole di accesso; la pagina dei prezzi e gli upgrade nell'app si adeguano da soli                                                                                                                                        |
| `upgrade-template` | Porta nel tuo progetto i miglioramenti successivi del template e risolve i conflitti secondo le regole di [docs/guides/upgrading.md](docs/guides/upgrading.md)                                                                                                                |

Gli hook git di `lefthook.yml` tengono tutto in riga: pre-commit formatta e controlla i file in stage in pochi secondi, commit-msg impone Conventional Commits e pre-push esegue `typecheck`, i test interessati e i controlli su invarianti, dipendenze, codice morto e duplicati, così ciò che l'agente aggiunge resta coerente con tutto il resto.

### Comandi

Da eseguire dalla radice del repository.

| Comando                                               | Azione                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `bun run dev`                                         | Server di sviluppo Vite con ricaricamento a caldo                                     |
| `bun run test`                                        | Genera, applica le migrazioni, poi esegue i progetti di test node, workerd e Chromium |
| `bun run test:e2e`                                    | Playwright su `wrangler dev`                                                          |
| `bun run typecheck`                                   | `bun check` più `svelte-check` in ogni pacchetto Svelte                               |
| `bun run lint` / `bun run format`                     | `bun fmt`, oxlint e le regole sui template Svelte                                     |
| `bun run check:invariants`                            | Le regole del repository in `scripts/rules.ts`                                        |
| `bun run check:deps` / `check:unused` / `check:dupes` | dependency-cruiser e sherif, knip, jscpd                                              |
| `bun run db:generate`                                 | Crea una migrazione dalle modifiche allo schema                                       |
| `bun run db:migrate`                                  | Applica le migrazioni (in locale, oppure su `DATABASE_URL`)                           |
| `bun run deploy:rollback`                             | Riporta la produzione alla versione precedente                                        |

### Deploy

Il merge su `main` fa il deploy: la CI migra il database di produzione, pubblica il Worker ed esegue uno smoke test sull'URL live. Ogni pull request ha il suo URL di anteprima. La prima configurazione di Postgres, Hyperdrive, secret e regole del repository è un unico blocco CLI da copiare e incollare in [docs/guides/deploy.md](docs/guides/deploy.md).

## Architettura

```mermaid
flowchart LR
  Browser --> Assets["Asset statici<br/>marketing, blog"]
  Browser --> Hooks["hooks.server.ts<br/>sessione → locals.ctx, locals.user"]
  Hooks --> Route["Route adapter<br/>Ctx + Actor"]
  Jobs["src/worker.ts<br/>cron, workflow, webhook"] --> UseCase
  Route --> UseCase["packages/core<br/>caso d'uso + autorizzazione"]
  UseCase --> Ports{{"porte"}}
  Ports --> Repos["db/repositories"] --> DB[("Postgres<br/>via Hyperdrive")]
  Ports --> Adapters["adapter"]
  Adapters --> Creem["Creem"]
  Adapters --> Email["Email Service"]
  Adapters --> R2["R2<br/>upload prefirmati"]
```

L'identità scorre in una sola direzione: `hooks.server.ts` risolve la sessione in `locals.user` e costruisce il `Ctx` della richiesta, la route trasforma l'utente in un `Actor` e il caso d'uso filtra ogni query in base a esso. Le route sono adapter sottili; logica e autorizzazione stanno in `packages/core/src/<feature>/service.ts`, che vede solo porte, quindi una route non può dimenticare un controllo dei permessi e il core non tocca mai Cloudflare, Drizzle o un SDK. Le pagine pubbliche sono prerenderizzate e servite come asset statici senza invocare il Worker.

```
.
├── apps/web/        app SvelteKit: route, composition root, adapter, schema Drizzle, migrazioni
├── packages/core/   casi d'uso per funzionalità: dominio, porte, validazione, servizio
├── packages/errors/ AppError, parse, mappatura HTTP, log strutturato
├── packages/ui/     design token e componenti di base
├── scripts/         runner delle invarianti, scansione dei secret, regole sui template Svelte, catalogo
├── docs/            architettura, guide e decisioni (ADR)
├── .agents/skills/  setup, add-feature, add-plan, upgrade-template
├── .github/         CI, anteprime, backup, regole del branch
├── DESIGN.md        regole di design
└── AGENTS.md        le invarianti che ogni modifica rispetta
```

| Livello        | Scelta                                                                           |
| -------------- | -------------------------------------------------------------------------------- |
| Framework      | SvelteKit 3 (rune di Svelte 5) su Workers con `@sveltejs/adapter-cloudflare`     |
| Database       | Postgres tramite Hyperdrive: Neon, Supabase, RDS, self-hosted                    |
| ORM            | Drizzle (`postgres.js`, migrazioni con `drizzle-kit`) dietro porte repository    |
| Autenticazione | better-auth con il plugin `organization`                                         |
| Pagamenti      | Creem (Merchant of Record)                                                       |
| i18n           | Paraglide JS 2, solo inglese e pronto per altre lingue                           |
| Form           | `use:enhance` progressivo + zod v4 nel caso d'uso                                |
| Stile          | Tailwind CSS v4 + `@lucide/svelte`                                               |
| IA             | Vercel AI SDK + `workers-ai-provider` (facoltativo)                              |
| Test           | Vitest (node + workerd + Chromium), fast-check, Playwright                       |
| Strumenti      | Bun (mise), `bun fmt`, oxlint, dependency-cruiser, knip, jscpd, sherif, lefthook |

## Documentazione

La documentazione è in inglese, scritta sia per te sia per l'agente e verificata sul codice.

| Documento                                                                                                                                                                                     | Contenuto                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [guides/local-development.md](docs/guides/local-development.md) · [guides/setup.md](docs/guides/setup.md)                                                                                     | Da zero all'app in locale, fino al deploy                            |
| [architecture/overview.md](docs/architecture/overview.md)                                                                                                                                     | L'esagono, la composition root, errori, script                       |
| [guides/adding-features.md](docs/guides/adding-features.md)                                                                                                                                   | La ricetta: schema, repository, caso d'uso, route, interfaccia, test |
| [architecture/database.md](docs/architecture/database.md)                                                                                                                                     | Cache di Hyperdrive, migrazioni, Neon, tipi per il denaro            |
| [architecture/auth.md](docs/architecture/auth.md)                                                                                                                                             | Metodi di accesso, organizzazioni e permessi, email                  |
| [guides/accounts.md](docs/guides/accounts.md)                                                                                                                                                 | Impostazioni, avatar, inviti, onboarding, eliminazione               |
| [architecture/multi-tenancy.md](docs/architecture/multi-tenancy.md)                                                                                                                           | L'organizzazione come tenant, isolamento applicativo, RLS            |
| [architecture/billing.md](docs/architecture/billing.md) · [architecture/plans.md](docs/architecture/plans.md)                                                                                 | Creem, webhook, piani, prove gratuite, quote                         |
| [architecture/notifications.md](docs/architecture/notifications.md) · [architecture/streaming.md](docs/architecture/streaming.md) · [architecture/realtime.md](docs/architecture/realtime.md) | SSE, riconnessioni, il sidecar WebSocket                             |
| [architecture/cloudflare.md](docs/architecture/cloudflare.md) · [architecture/observability.md](docs/architecture/observability.md)                                                           | KV, R2, cron, code, workflow, IA, log                                |
| [guides/blog.md](docs/guides/blog.md) · [architecture/newsletter.md](docs/architecture/newsletter.md) · [architecture/analytics.md](docs/architecture/analytics.md)                           | Contenuti, doppio opt-in, PostHog subordinato al consenso            |
| [guides/i18n.md](docs/guides/i18n.md) · [DESIGN.md](DESIGN.md)                                                                                                                                | Paraglide, il kit di componenti, le regole di stile                  |
| [guides/testing.md](docs/guides/testing.md)                                                                                                                                                   | I livelli di test, gli hook e la CI                                  |
| [architecture/security.md](docs/architecture/security.md) · [guides/ai-compliance.md](docs/guides/ai-compliance.md)                                                                           | Ogni difesa, e gli obblighi di trasparenza sull'IA                   |
| [guides/deploy.md](docs/guides/deploy.md) · [architecture/flags.md](docs/architecture/flags.md) · [architecture/backups.md](docs/architecture/backups.md)                                     | Provisioning, CI, flag, rollback, backup                             |
| [guides/upgrading.md](docs/guides/upgrading.md)                                                                                                                                               | Portare nel tuo progetto i miglioramenti del template                |
| [decisions/](docs/decisions/)                                                                                                                                                                 | Perché il template è costruito così, un ADR per decisione            |

## Contribuire

I contributi sono benvenuti. Lavora su un branch a partire da `main` e apri una pull request: la CI controlla che i titoli seguano Conventional Commits, poi esegue i controlli su invarianti e secret, lint, tipi, confini delle dipendenze, codice morto e duplicati, test, una build con un limite sulla dimensione del bundle, i test end-to-end e un audit delle dipendenze. [AGENTS.md](AGENTS.md) descrive come è organizzato il codice e cosa significa "finito".

## Sicurezza

- L'autorizzazione sta nei casi d'uso, mai nelle route, e i ruoli nelle organizzazioni vengono sempre letti dal database, mai presi per buoni dal client.
- Gli endpoint di autenticazione hanno un rate limit, nessun modulo rivela se un'email ha un account e le password presenti in violazioni note vengono rifiutate.
- Gli errori imprevisti restituiscono solo un id di correlazione, e gli header di sicurezza coprono sia le risposte del Worker sia gli asset statici.
- I secret stanno in `.dev.vars` in locale e in `wrangler secret put` in produzione; `check:secrets` blocca le credenziali committate, e le nuove release npm devono avere una settimana prima che Bun le installi.

Segnala le vulnerabilità in privato tramite un [avviso di sicurezza su GitHub](https://github.com/lowsbarrel/sveltekit-cf-template/security/advisories/new) invece che con una issue pubblica.

## Licenza

Questo repository è distribuito con [licenza MIT](LICENSE).
