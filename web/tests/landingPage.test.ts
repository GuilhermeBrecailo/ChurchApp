import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { defaultLandingConfig, normalizeLandingConfig } from "../app/utils/landingConfig.ts";
import {
  acceptPreviewMessage,
  heroCtaHref,
  isLandingDirty,
  paletteForBackground,
  visibleSections,
} from "../app/utils/landingPage.ts";

describe("página pública: botão da capa", () => {
  it("SCHEDULE leva para os horários", () => {
    assert.equal(heroCtaHref({ kind: "SCHEDULE", label: "Ver cultos" }, {}), "#proximos-cultos");
  });

  it("WHATSAPP usa o número da igreja só com dígitos", () => {
    assert.equal(
      heroCtaHref({ kind: "WHATSAPP", label: "Fale" }, { whatsapp: "(44) 99999-0000" }),
      "https://wa.me/5544999990000",
    );
    assert.equal(
      heroCtaHref({ kind: "WHATSAPP", label: "Fale" }, { whatsapp: "+55 44 99999-0000" }),
      "https://wa.me/5544999990000",
    );
  });

  it("WHATSAPP sem número cadastrado: sem botão", () => {
    assert.equal(heroCtaHref({ kind: "WHATSAPP", label: "Fale" }, { whatsapp: null }), null);
    assert.equal(heroCtaHref({ kind: "WHATSAPP", label: "Fale" }, { whatsapp: "abc" }), null);
  });

  it("LINK usa o endereço salvo; sem botão configurado, nada", () => {
    assert.equal(heroCtaHref({ kind: "LINK", label: "Ir", url: "https://a.com" }, {}), "https://a.com");
    assert.equal(heroCtaHref({ kind: "LINK", label: "Ir" }, {}), null);
    assert.equal(heroCtaHref(undefined, {}), null);
  });
});

describe("página pública: blocos visíveis", () => {
  it("padrão: tudo menos Sobre nós, na ordem de sempre", () => {
    assert.deepEqual(visibleSections(defaultLandingConfig(), {}), [
      "MOMENTS",
      "SCHEDULE",
      "FEED",
      "VERSES",
      "DEVOTIONALS",
      "JOIN",
    ]);
  });

  it("bloco sem conteúdo some", () => {
    assert.ok(!visibleSections(defaultLandingConfig(), { FEED: false }).includes("FEED"));
  });

  it("respeita ordem e blocos desligados da igreja", () => {
    const config = normalizeLandingConfig({
      sections: [
        { type: "ABOUT", enabled: true },
        { type: "JOIN", enabled: true },
        { type: "SCHEDULE", enabled: false },
      ],
    });
    assert.deepEqual(visibleSections(config, {}).slice(0, 3), ["ABOUT", "JOIN", "MOMENTS"]);
    assert.ok(!visibleSections(config, {}).includes("SCHEDULE"));
  });
});

describe("página pública: prévia ao vivo", () => {
  const ctx = { origin: "https://churchapp.site", preview: true };
  const message = (data: unknown, origin = "https://churchapp.site") => ({ origin, data });

  it("aceita rascunho da mesma origem no modo prévia", () => {
    const config = acceptPreviewMessage(
      message({ type: "churchapp:landing-preview", config: { hero: { layout: "SPLIT" } } }),
      ctx,
    );
    assert.equal(config?.hero.layout, "SPLIT");
    assert.equal(config?.sections.length, 7);
  });

  it("ignora outra origem, fora do modo prévia ou mensagem estranha", () => {
    const valid = { type: "churchapp:landing-preview", config: {} };
    assert.equal(acceptPreviewMessage(message(valid, "https://evil.com"), ctx), null);
    assert.equal(acceptPreviewMessage(message(valid), { ...ctx, preview: false }), null);
    assert.equal(acceptPreviewMessage(message({ type: "outra", config: {} }), ctx), null);
    assert.equal(acceptPreviewMessage(message("texto"), ctx), null);
  });

  it("na prévia, imagem embutida (demo) é aceita só em campo de imagem", () => {
    const config = acceptPreviewMessage(
      message({ type: "churchapp:landing-preview", config: { hero: { imageUrl: "data:image/png;base64,AA" } } }),
      ctx,
    );
    assert.equal(config?.hero.imageUrl, "data:image/png;base64,AA");
  });
});

describe("revisão: correções", () => {
  it("botão SCHEDULE some quando o bloco de cultos não aparece", () => {
    assert.equal(heroCtaHref({ kind: "SCHEDULE", label: "Cultos" }, { scheduleVisible: false }), null);
    assert.equal(heroCtaHref({ kind: "SCHEDULE", label: "Cultos" }, { scheduleVisible: true }), "#proximos-cultos");
  });

  it("fundo claro força letra escura; fundo escuro força letra clara", () => {
    const light = paletteForBackground("#FFFFFF");
    assert.equal(light["--ink"], "#221F1A");
    assert.equal(light["--paper"], "#FFFFFF");
    const dark = paletteForBackground("#0B1F44");
    assert.equal(dark["--ink"], "#F3EFE6");
    assert.equal(dark["--paper"], "#0B1F44");
    assert.deepEqual(paletteForBackground(undefined), {});
  });

  it("mesma config com chaves em outra ordem não conta como mudança", () => {
    const saved = JSON.stringify(normalizeLandingConfig({ hero: { layout: "SPLIT", title: "A" } }, { allowInlineImages: true }));
    assert.equal(isLandingDirty({ hero: { title: "A", layout: "SPLIT" } }, saved), false);
    assert.equal(isLandingDirty({ hero: { title: "B", layout: "SPLIT" } }, saved), true);
  });
});
