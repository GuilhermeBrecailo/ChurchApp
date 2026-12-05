// Configuração da página pública (landing) da igreja.
// ESPELHO de api/src/domain/landingConfig.ts: mudou lá, muda aqui. Única
// diferença: aqui existe allowInlineImages (a demo guarda imagem como data:/blob:);
// a API nunca aceita imagem embutida.
// normalizeLandingConfig nunca lança: qualquer valor salvo (antigo, parcial ou
// corrompido) vira uma config completa, com o padrão igual à página de sempre.

export const LANDING_SECTION_TYPES = ["MOMENTS", "SCHEDULE", "ABOUT", "FEED", "VERSES", "DEVOTIONALS", "JOIN"] as const;
export type LandingSectionType = (typeof LANDING_SECTION_TYPES)[number];

export const HERO_LAYOUTS = ["FULL_PHOTO", "SPLIT", "TEXT"] as const;
export type HeroLayout = (typeof HERO_LAYOUTS)[number];

export const CTA_KINDS = ["SCHEDULE", "WHATSAPP", "LINK"] as const;
export type CtaKind = (typeof CTA_KINDS)[number];

export type LandingCta = { kind: CtaKind; label: string; url?: string };

export type LandingConfig = {
  version: 1;
  hero: { layout: HeroLayout; title?: string; subtitle?: string; imageUrl?: string; cta?: LandingCta };
  theme: { backgroundColor?: string };
  about: { title?: string; text?: string; imageUrl?: string };
  sections: { type: LandingSectionType; enabled: boolean }[];
};

export const LANDING_LIMITS = { heroTitle: 80, heroSubtitle: 240, ctaLabel: 40, aboutTitle: 80, aboutText: 2000 } as const;

const DISABLED_BY_DEFAULT: LandingSectionType[] = ["ABOUT"];

export function defaultLandingConfig(): LandingConfig {
  return {
    version: 1,
    hero: { layout: "TEXT" },
    theme: {},
    about: {},
    sections: LANDING_SECTION_TYPES.map((type) => ({ type, enabled: !DISABLED_BY_DEFAULT.includes(type) })),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function color(value: unknown): string | undefined {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : undefined;
}

// Só http(s) ou arquivo enviado para a igreja. Nada de javascript:, data: etc.
export function safeLandingUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const url = value.trim();
  if (!url || url.length > 2000) return undefined;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/uploads/church/")) return url;
  return undefined;
}

export type NormalizeOptions = { allowInlineImages?: boolean };

// Imagem: além de safeLandingUrl, com allowInlineImages aceita blob: e
// data:image/(png|jpeg|webp) — só vai em <img src>, nunca em link.
function safeImageUrl(value: unknown, options: NormalizeOptions): string | undefined {
  const url = safeLandingUrl(value);
  if (url || !options.allowInlineImages || typeof value !== "string") return url;
  const inline = value.trim();
  if (/^blob:/i.test(inline)) return inline;
  if (/^data:image\/(png|jpeg|webp);base64,/i.test(inline)) return inline;
  return undefined;
}

// Link digitado sem esquema ("www.igreja.com") ganha https://, como o site do
// rodapé. Com outro esquema (javascript:, mailto:...) fica como está e cai fora.
function withHttps(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const url = value.trim();
  if (!url || /\s/.test(url) || url.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
  return `https://${url}`;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function normalizeCta(raw: unknown): LandingCta | undefined {
  if (!isRecord(raw)) return undefined;
  const kind = CTA_KINDS.includes(raw.kind as CtaKind) ? (raw.kind as CtaKind) : undefined;
  const label = text(raw.label, LANDING_LIMITS.ctaLabel);
  if (!kind || !label) return undefined;
  if (kind !== "LINK") return { kind, label };
  const url = safeLandingUrl(withHttps(raw.url));
  return url ? { kind, label, url } : undefined;
}

function normalizeSections(raw: unknown): LandingConfig["sections"] {
  const defaults = defaultLandingConfig().sections;
  const seen = new Set<LandingSectionType>();
  const sections: LandingConfig["sections"] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!isRecord(item)) continue;
    const type = item.type as LandingSectionType;
    if (!LANDING_SECTION_TYPES.includes(type) || seen.has(type)) continue;
    seen.add(type);
    const fallback = defaults.find((section) => section.type === type)!.enabled;
    sections.push({ type, enabled: typeof item.enabled === "boolean" ? item.enabled : fallback });
  }
  for (const section of defaults) {
    if (!seen.has(section.type)) sections.push({ ...section });
  }
  return sections;
}

const withoutUndefined = <T extends Record<string, unknown>>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;

export function normalizeLandingConfig(raw: unknown, options: NormalizeOptions = {}): LandingConfig {
  const source = isRecord(raw) ? raw : {};
  const hero = isRecord(source.hero) ? source.hero : {};
  const theme = isRecord(source.theme) ? source.theme : {};
  const about = isRecord(source.about) ? source.about : {};

  return {
    version: 1,
    hero: withoutUndefined({
      layout: oneOf(hero.layout, HERO_LAYOUTS, "TEXT"),
      title: text(hero.title, LANDING_LIMITS.heroTitle),
      subtitle: text(hero.subtitle, LANDING_LIMITS.heroSubtitle),
      imageUrl: safeImageUrl(hero.imageUrl, options),
      cta: normalizeCta(hero.cta),
    }),
    theme: withoutUndefined({ backgroundColor: color(theme.backgroundColor) }),
    about: withoutUndefined({
      title: text(about.title, LANDING_LIMITS.aboutTitle),
      text: text(about.text, LANDING_LIMITS.aboutText),
      imageUrl: safeImageUrl(about.imageUrl, options),
    }),
    sections: normalizeSections(source.sections),
  };
}
