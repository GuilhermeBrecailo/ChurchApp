# Landing personalizável da igreja (`/c/<slug>`) — design

## Intenção

A página pública da igreja hoje é bonita mas rígida: a igreja só muda cor de
destaque, cor da letra, estilo da letra, contatos, endereço e logo. Não há capa,
não dá para escrever um "sobre nós", esconder ou reordenar seções, e o texto de
boas-vindas nem é salvo (o front lê `welcomeMessage`, mas a API não tem a coluna).
O pedido (Guilherme, pastor da Quadrangular Califórnia): uma landing bonita, que
pode partir de um modelo padrão, mas que a igreja personalize bastante.

## Metas

- Página montada por **blocos de um modelo**: a igreja liga/desliga, reordena e
  escreve o texto de cada bloco.
- **Capa** com foto, título, frase de boas-vindas e botão de ação, em 3 estilos.
- Bloco novo **Sobre nós** (texto + foto).
- **Cor de fundo** além das duas cores de hoje.
- **Prévia ao vivo** enquanto edita.
- Quem não configurar nada vê a página de hoje (mesma ordem e conteúdo).

## Não-metas (agora)

- Editor livre de layout/arrastar componentes, várias páginas, domínio próprio.
- Etapa 2 (outro PR): Pastores e liderança, Galeria, Como chegar (mapa).

## Anti-metas

- Igreja que não mexe em nada ficar com página pior ou quebrada.
- Texto/URL da igreja virar vetor de XSS (tudo renderizado como texto; links só
  `https://`, `http://`, `wa.me`, ou arquivos nossos em `/uploads/`).
- Quebrar a página pública de igrejas existentes durante o deploy.

## Abordagens consideradas

1. **Config JSON no Crunch (escolhida).** Uma coluna `landingConfig Json?` com
   esquema versionado e validado (zod). Flexível para blocos novos sem migration;
   não mexe em dados existentes; default = página de hoje.
2. Tabelas próprias (LandingSection, LandingBlock…). Mais "relacional", mas muita
   migration e CRUD para conteúdo que é sempre lido inteiro de uma vez.
3. Editor livre (estilo construtor de sites). Mais poder, mas difícil de deixar
   bonito em qualquer igreja e ruim de usar no celular — contra o "pode ser meio
   padrão".

Guilherme aprovou o caminho 1 (blocos de modelo, config numa coluna, etapas).

## Modelo de dados

`Crunch.landingConfig Json?` (migration só adiciona a coluna).

```ts
type LandingConfig = {
  version: 1;
  hero: {
    layout: "FULL_PHOTO" | "SPLIT" | "TEXT";   // default TEXT (= hoje)
    title?: string;          // <= 80; vazio => nome da igreja
    subtitle?: string;       // <= 240; vazio => frase padrão de hoje
    imageUrl?: string;       // nosso /uploads/ ou https
    cta?: { label: string /* <=40 */; kind: "SCHEDULE" | "WHATSAPP" | "LINK"; url?: string };
  };
  theme: { backgroundColor?: string /* #RRGGBB */ };
  about: { title?: string /* <=80 */; text?: string /* <=2000 */; imageUrl?: string };
  sections: { type: SectionType; enabled: boolean }[];
};
type SectionType = "MOMENTS" | "SCHEDULE" | "ABOUT" | "FEED" | "VERSES" | "DEVOTIONALS" | "JOIN";
```

- Ordem default: MOMENTS, SCHEDULE, ABOUT(desligado), FEED, VERSES, DEVOTIONALS,
  JOIN — igual à página de hoje. Rodapé (contatos) fica sempre no fim.
- **Normalização** (mesma função na API e no web): tipos desconhecidos são
  descartados, tipos faltando entram no fim com o default, duplicados removidos,
  textos cortados, cores/URLs inválidas viram `undefined`. Assim, config antiga
  ou parcial sempre renderiza.
- Seções sem conteúdo continuam escondidas como hoje (ex.: mural vazio).

## API

- `PATCH /api/church` aceita `landingConfig` (mesmo endpoint de cores/fonte).
  Validação/normalização em `api/src/domain/landingConfig.ts`. Exige o recurso
  `CUSTOM_PUBLIC_PAGE` (igual às cores), mesmas regras de papel.
- `POST /api/church/uploads/landing-image`: igual ao upload de foto (5 MB,
  PNG/JPEG/WEBP), salva em `uploads/church/<id>/landing/<uuid>.<ext>` e **não**
  mexe no logo. Retorna `{url}`.
- `GET /public/church/:slug`: `church.landingConfig` já normalizado.
- `welcomeMessage`: passa a vir de `landingConfig.hero.subtitle` (o front deixa de
  ler o campo que não existe).

## Web

- `web/app/utils/landingConfig.ts`: tipos, default e `normalizeLandingConfig`
  (espelho da API; testado).
- `pages/c/[slug].vue`: a capa usa `hero` (3 layouts); as seções do `<main>` são
  renderizadas na ordem de `sections` (um `v-for` com os blocos atuais dentro de
  `v-if` por tipo — sem reescrever os blocos). Novo bloco ABOUT. `--church-bg`
  vem de `theme.backgroundColor`.
- Prévia: a página aceita `?preview=1` e, só nesse modo, escuta `postMessage` da
  mesma origem com um rascunho de `landingConfig` (o editor manda a cada mudança).
- Editor: novo cartão "Conteúdo da página" em Configurações → Página pública:
  estilo da capa (3 opções), foto da capa (upload), título, frase, botão (tipo +
  texto + link), Sobre nós (título, texto, foto), lista de blocos com chave
  liga/desliga e botões subir/descer (acessível, sem biblioteca de arrastar),
  cor de fundo, e a prévia (iframe) ao lado no desktop / botão "Ver prévia" no
  celular. Salva junto com o resto em "Salvar página pública".
- Demo: mesmos campos/rotas no backend de demonstração.

## Testes

- API: normalização (defaults, desconhecidos, duplicados, limites, URLs/cores
  inválidas), PATCH salva e bloqueia no plano FREE, payload público traz a config.
- Web: normalização (espelho), demo salva/devolve a config.

## O que fica para quem constrói

Textos de ajuda, ícones, espaçamentos e o visual exato dos 3 estilos de capa,
seguindo o estilo editorial atual da página.
