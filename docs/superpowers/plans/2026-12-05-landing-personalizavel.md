# Landing personalizável — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A página `/c/<slug>` vira uma landing de blocos de modelo que a igreja personaliza (capa, Sobre nós, ordem/visibilidade dos blocos, cor de fundo) com prévia ao vivo.

**Architecture:** Uma coluna `Crunch.landingConfig Json?` guarda uma config versionada. A mesma função `normalizeLandingConfig` (API e web) transforma qualquer valor salvo em config completa com defaults iguais à página de hoje. A página renderiza a capa e as seções na ordem da config; o editor em Configurações → Página pública salva via `PATCH /api/church` e manda o rascunho para um iframe de prévia via `postMessage`.

**Tech Stack:** Fastify + Prisma + zod (api), Nuxt 4 + Vuetify (web), backend de demo em `web/demo`.

**Spec:** `docs/superpowers/specs/2026-12-05-landing-personalizavel-design.md`

## Global Constraints

- Branch sobre `feat/culto-sem-horario` (#28 mexe em `[slug].vue`).
- Sem dependências novas.
- Limites: `hero.title` <= 80, `hero.subtitle` <= 240, `cta.label` <= 40, `about.title` <= 80, `about.text` <= 2000.
- Cores: `^#[0-9a-fA-F]{6}$`. URLs: `https://`, `http://`, ou caminho/URL contendo `/uploads/church/`.
- `hero.layout` default `"TEXT"`; ordem default `MOMENTS, SCHEDULE, ABOUT(off), FEED, VERSES, DEVOTIONALS, JOIN`.
- Editar `landingConfig` e enviar imagem da landing exigem o recurso `CUSTOM_PUBLIC_PAGE`.
- Todo texto da igreja é renderizado como texto (nunca `v-html`).
- Textos de UI em pt-BR.

## Review Focus

1. Config salva antiga/parcial/corrompida (ex.: `sections` com tipo removido, `null`, string) — a página deve renderizar com defaults, nunca quebrar. (Task 1 testes de normalização com lixo.)
2. Igreja sem `landingConfig` — página igual à de hoje (mesma ordem, capa TEXT, frase padrão). (Task 1 e Task 4.)
3. `cta.kind = "WHATSAPP"` sem WhatsApp cadastrado / `"LINK"` sem url — botão some em vez de link quebrado. (Task 4 helper `heroCtaHref` testado.)
4. Link `javascript:` ou `data:` em `imageUrl`/`cta.url` — descartado. (Task 1.)
5. Mensagem `postMessage` de outra origem ou fora de `?preview=1` — ignorada. (Task 5 helper `acceptPreviewMessage` testado.)

---

### Task 1: Config de landing (domínio, espelho no web)

**Files:**
- Create: `api/src/domain/landingConfig.ts`, `api/tests/landingConfig.test.ts`
- Create: `web/app/utils/landingConfig.ts`, `web/tests/landingConfig.test.ts`

**Interfaces:**
- Produces (ambos os arquivos, mesmos nomes):
  - `LANDING_SECTION_TYPES = ["MOMENTS","SCHEDULE","ABOUT","FEED","VERSES","DEVOTIONALS","JOIN"] as const`
  - `type LandingSectionType`, `type HeroLayout = "FULL_PHOTO"|"SPLIT"|"TEXT"`, `type CtaKind = "SCHEDULE"|"WHATSAPP"|"LINK"`, `type LandingConfig` (forma do spec)
  - `defaultLandingConfig(): LandingConfig`
  - `normalizeLandingConfig(raw: unknown): LandingConfig` — nunca lança.
- API only: `parseLandingConfigInput(raw: unknown): LandingConfig` — lança `DomainError("Configuração da página inválida")` se `raw` não for objeto; senão `normalizeLandingConfig`.

- [ ] **Step 1: Testes (API `landingConfig.test.ts`, web `landingConfig.test.ts` com os mesmos casos)**
  - `normalizeLandingConfig(undefined)` deep-equals `defaultLandingConfig()`; default `sections.map(s=>s.type)` = ordem dos Global Constraints e só ABOUT `enabled:false`; `hero.layout === "TEXT"`.
  - entrada com `sections: [{type:"JOIN",enabled:true},{type:"X"},{type:"JOIN",enabled:false},"lixo"]` → primeiro item `JOIN` enabled, sem `X`, sem JOIN duplicado, e os 6 tipos restantes no fim na ordem default.
  - `hero.title` com 100 chars → 80; `about.text` 3000 → 2000; strings só com espaço → `undefined`.
  - `theme.backgroundColor: "red"` → `undefined`; `"#0B1F44"` mantido.
  - `hero.imageUrl: "javascript:alert(1)"` e `"data:image/png;base64,x"` → `undefined`; `"https://x.com/a.png"` e `"/uploads/church/1/landing/a.png"` mantidos.
  - `hero.cta: {kind:"LINK", label:"Ir"}` sem url → `cta` `undefined`; `{kind:"WHATSAPP", label:""}` → `undefined` (label obrigatório).
  - `hero.layout: "OUTRO"` → `"TEXT"`.
  - API: `parseLandingConfigInput("x")` lança `DomainError`.

- [ ] **Step 2: Rodar e ver falhar** — `cd api && npx jest tests/landingConfig.test.ts`; `cd web && npx tsx --test tests/landingConfig.test.ts`. Esperado: módulo inexistente.

- [ ] **Step 3: Implementar** os dois arquivos (código igual, sem zod no web; na API pode usar funções puras também — manter idênticos facilita espelhar).

- [ ] **Step 4: Rodar e ver passar.**

- [ ] **Step 5: Commit** `feat(landing): config normalizada da landing (api + web)`

### Task 2: Persistência e API

**Files:**
- Modify: `api/src/infrastructure/database/prisma/schema.prisma` (model `Crunch`: `landingConfig Json?`)
- Create: `api/src/infrastructure/database/prisma/migrations/20261205120000_church_landing_config/migration.sql` (`ALTER TABLE "Crunch" ADD COLUMN "landingConfig" JSONB;`)
- Modify: `api/src/interfaces/adapters/userAdapters.ts` (`updateOwnChurch` ~969-1207: aceitar `landingConfig`, nos dois ramos de update e no select de retorno; `uploadChurchPhoto` ~821 extrair helper e criar `uploadLandingImage`)
- Modify: `api/src/interfaces/routes/UserRoutes.ts` (rota `POST /api/church/uploads/landing-image`)
- Modify: `api/src/application/use-cases/...GetPublicChurchBySlugUseCase.ts` (select `landingConfig`), `api/src/interfaces/adapters/publicChurchAdapters.ts` (`church.landingConfig = normalizeLandingConfig(...)`)
- Test: `api/tests/userAdapters.test.ts`, `api/tests/publicChurchAdapters.test.ts`

**Interfaces:**
- Consumes: `parseLandingConfigInput`, `normalizeLandingConfig` (Task 1).
- Produces: `PATCH /api/church` body `{ landingConfig?: unknown }` → resposta inclui `landingConfig` normalizado; `POST /api/church/uploads/landing-image` (multipart, 1 arquivo, 5 MB, PNG/JPEG/WEBP) → `{ url, key, mimeType, size }`, grava em `uploads/church/<churchId>/landing/<uuid>.<ext>`, não altera `logo`; `GET /public/church/:slug` → `church.landingConfig: LandingConfig`.

- [ ] **Step 1: Testes que falham**
  - userAdapters: PATCH com `landingConfig` em igreja FREE → rejeita (mesma mensagem/feature de `accentColor`); em PRO → `crunch.update` recebe `landingConfig` normalizado (ex.: título de 100 chars salvo com 80).
  - publicChurchAdapters: igreja sem `landingConfig` → payload `church.landingConfig` deep-equals `defaultLandingConfig()`; com config salva com tipo desconhecido → normalizado.
- [ ] **Step 2: Rodar e ver falhar** (`npx jest tests/userAdapters.test.ts tests/publicChurchAdapters.test.ts`).
- [ ] **Step 3: Implementar** schema + migration + `npx prisma generate --schema=src/infrastructure/database/prisma/schema.prisma`; adapters e rota (upload reaproveita a validação de tipo/tamanho do `uploadChurchPhoto` via helper `saveChurchImage(request, churchId, folder: "photos"|"landing")`).
- [ ] **Step 4: Rodar** `npx tsc --noEmit && npx eslint . && npx jest --runInBand` — tudo verde.
- [ ] **Step 5: Commit** `feat(landing): salvar landingConfig e imagem da landing`

### Task 3: Demo

**Files:**
- Modify: `web/demo/types.ts` (`DemoChurch.landingConfig?: unknown`), `web/demo/handlers/church.ts` (`UPDATABLE_FIELDS` + normalização no PATCH; `publicChurchPayload` devolve `landingConfig: normalizeLandingConfig(...)`; rota `POST /api/church/uploads/landing-image` igual à de foto sem mexer no logo), `web/demo/lib.ts` (format da igreja)
- Test: `web/tests/demoServer.test.ts`

**Interfaces:** Consumes `normalizeLandingConfig` de `web/app/utils/landingConfig.ts`. Produces o mesmo contrato da Task 2 na demo.

- [ ] **Step 1: Teste** "salva e devolve a configuração da landing": PATCH `/api/church` com `{landingConfig:{hero:{layout:"SPLIT",title:"Bem-vindo"}}}` → GET público da Esperança traz `landingConfig.hero.layout === "SPLIT"` e `sections.length === 7`.
- [ ] **Step 2: ver falhar; Step 3: implementar; Step 4: `TZ=UTC npm test` verde.**
- [ ] **Step 5: Commit** `feat(landing): demo aceita landingConfig`

### Task 4: Página pública renderiza a config

**Files:**
- Modify: `web/composables/useChurchLanding.ts` (tipo `church.landingConfig?: LandingConfig`; remover uso de `welcomeMessage`)
- Create: `web/app/components/Landing/Hero.vue`, `web/app/components/Landing/About.vue`
- Create: `web/app/utils/landingPage.ts` (helpers puros), Test: `web/tests/landingPage.test.ts`
- Modify: `web/app/pages/c/[slug].vue` (capa → `LandingHero`; `<main>` vira `v-for` sobre `visibleSections` com os blocos atuais em `v-if` por tipo; MOMENTS sai de antes do `<main>` para dentro do loop; `--church-bg`)

**Interfaces:**
- Consumes: `LandingConfig`, `normalizeLandingConfig` (Task 1).
- Produces:
  - `heroCtaHref(cta: LandingConfig["hero"]["cta"], ctx: { whatsapp?: string | null }): string | null` — SCHEDULE → `"#cultos"`; WHATSAPP → `https://wa.me/<só dígitos>` ou `null` sem número; LINK → `cta.url` ou `null`.
  - `visibleSections(config: LandingConfig, has: Partial<Record<LandingSectionType, boolean>>): LandingSectionType[]` — habilitadas, na ordem, e removendo as que `has[type] === false` (sem conteúdo).
  - `LandingHero` props: `{ hero: LandingConfig["hero"]; name: string; location: string; logo?: string|null; initials: string; ctaHref: string|null }`. `LandingAbout` props: `{ about: LandingConfig["about"] }`.

- [ ] **Step 1: Testes** (`landingPage.test.ts`): `heroCtaHref` (3 tipos + nulos, `"(44) 99999-0000"` → `https://wa.me/44999990000`); `visibleSections(default, {})` = default sem ABOUT; com `{FEED:false}` some FEED; ordem customizada respeitada.
- [ ] **Step 2: ver falhar; Step 3: implementar** helpers e componentes. Capa: TEXT = layout atual; SPLIT = texto à esquerda, foto à direita (empilha no celular); FULL_PHOTO = foto de fundo com véu escuro e texto claro (sem foto cai para TEXT). Título vazio → nome da igreja; frase vazia → frase padrão atual. Fundo da página `var(--church-bg, <cor atual>)`. Seção de cultos com `id="cultos"`.
- [ ] **Step 4: `TZ=UTC npm test`, `npm run verify`, `npm run build` verdes.**
- [ ] **Step 5: Commit** `feat(landing): página pública monta capa e blocos pela config`

### Task 5: Editor + prévia ao vivo

**Files:**
- Create: `web/app/components/ChurchSettings/LandingEditor.vue`
- Modify: `web/app/components/ChurchSettings/PaginaPublica.vue` (inclui o editor; `landingConfig` entra no estado com "mudanças não salvas" e no `handleSave`)
- Modify: `web/composables/useChurch.ts` (`uploadLandingImage(file): Promise<{data?: {url:string}; error?: string}>` → `POST /api/church/uploads/landing-image`)
- Modify: `web/app/pages/c/[slug].vue` (modo `?preview=1`)
- Modify: `web/app/utils/landingPage.ts` (+ `acceptPreviewMessage`), Test: `web/tests/landingPage.test.ts`

**Interfaces:**
- Consumes: Task 1 tipos/default; Task 4 página; `updateOwnChurch` existente.
- Produces: `acceptPreviewMessage(event: { origin: string; data: unknown }, ctx: { origin: string; preview: boolean }): LandingConfig | null` — só aceita se `preview`, `origin` igual e `data.type === "churchapp:landing-preview"`; devolve `normalizeLandingConfig(data.config)`.

- [ ] **Step 1: Testes** `acceptPreviewMessage`: outra origem → null; `preview:false` → null; type errado → null; válido → config normalizada.
- [ ] **Step 2: ver falhar; Step 3: implementar.** Editor (cartão "Conteúdo da página"): estilo da capa (3 opções com miniatura), foto da capa (upload, 5 MB, botão remover), título, frase, botão (tipo SCHEDULE/WHATSAPP/LINK + texto + link quando LINK), Sobre nós (título, texto com contador, foto), Blocos (lista com nome amigável, `v-switch` e botões subir/descer com `aria-label`), Cor de fundo. Prévia: iframe `/c/<slug>?preview=1` ao lado no desktop (>= 1280px), botão "Ver prévia" que abre o mesmo iframe num overlay no celular; a cada mudança (debounce 250 ms) `iframe.contentWindow.postMessage({type:"churchapp:landing-preview", config}, location.origin)`. Plano FREE: cartão aparece bloqueado com o mesmo aviso de Pro das cores.
- [ ] **Step 4: `TZ=UTC npm test`, `npm run verify`, `npm run build` verdes; abrir a demo e conferir editor + prévia + página nos 3 estilos (desktop e 375px).**
- [ ] **Step 5: Commit** `feat(landing): editor da landing com prévia ao vivo`
