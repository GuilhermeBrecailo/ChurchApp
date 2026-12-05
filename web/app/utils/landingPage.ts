// Regras puras da página pública montada pela config da landing.
import { normalizeLandingConfig, type LandingConfig, type LandingCta, type LandingSectionType } from "./landingConfig";

// Número brasileiro sem DDI (10 ou 11 dígitos) ganha 55; com DDI fica como está.
function whatsappDigits(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if (digits.length >= 12 && digits.length <= 15) return digits;
  return null;
}

/** Para onde o botão da capa leva; null = não mostra o botão. */
export function heroCtaHref(
  cta: LandingCta | undefined,
  ctx: { whatsapp?: string | null; scheduleVisible?: boolean },
): string | null {
  if (!cta) return null;
  // Sem o bloco de cultos na página, o botão não teria para onde ir.
  if (cta.kind === "SCHEDULE") return ctx.scheduleVisible === false ? null : "#proximos-cultos";
  if (cta.kind === "WHATSAPP") {
    const digits = whatsappDigits(ctx.whatsapp);
    return digits ? `https://wa.me/${digits}` : null;
  }
  return cta.url ?? null;
}

/**
 * Blocos que aparecem, na ordem da igreja: só os ligados e, entre eles, só os
 * que têm conteúdo (has[tipo] === false esconde, como a página sempre fez).
 */
export function visibleSections(
  config: LandingConfig,
  has: Partial<Record<LandingSectionType, boolean>>,
): LandingSectionType[] {
  return config.sections
    .filter((section) => section.enabled && has[section.type] !== false)
    .map((section) => section.type);
}

export const LANDING_PREVIEW_MESSAGE = "churchapp:landing-preview";
export const LANDING_PREVIEW_READY = "churchapp:landing-preview-ready";

/**
 * Prévia ao vivo: o editor manda o rascunho para o iframe da página. Só vale
 * no modo ?preview=1 e vindo da mesma origem; o resto é ignorado.
 */
export function acceptPreviewMessage(
  event: { origin: string; data: unknown },
  ctx: { origin: string; preview: boolean },
): LandingConfig | null {
  if (!ctx.preview || event.origin !== ctx.origin) return null;
  const data = event.data as { type?: unknown; config?: unknown } | null;
  if (!data || typeof data !== "object" || data.type !== LANDING_PREVIEW_MESSAGE) return null;
  return normalizeLandingConfig(data.config, { allowInlineImages: true });
}

const LIGHT_PALETTE = { "--ink": "#221F1A", "--ink-soft": "#6B655C", "--line": "#E4DFD5", "--card": "#FFFFFF" };
const DARK_PALETTE = { "--ink": "#F3EFE6", "--ink-soft": "#B9B0A2", "--line": "#2C2820", "--card": "#201C16" };

/**
 * Fundo escolhido pela igreja: a letra segue o fundo (e não o tema claro/escuro
 * de quem visita), senão um fundo branco no modo escuro fica ilegível.
 */
export function paletteForBackground(color: string | undefined): Record<string, string> {
  if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return {};
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16) / 255);
  const linear = (channel: number) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!);
  return { "--paper": color, ...(luminance > 0.4 ? LIGHT_PALETTE : DARK_PALETTE) };
}

/** Compara pela forma normalizada: ordem de chaves ou campo vazio não contam como mudança. */
export function isLandingDirty(current: unknown, savedSnapshot: string): boolean {
  return JSON.stringify(normalizeLandingConfig(current, { allowInlineImages: true })) !== savedSnapshot;
}
