import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { defaultLandingConfig, LANDING_SECTION_TYPES, normalizeLandingConfig } from "../app/utils/landingConfig.ts";

describe("configuração da landing", () => {
  it("sem configuração salva, devolve a página de hoje", () => {
    const config = normalizeLandingConfig(undefined);
    assert.deepEqual(config, defaultLandingConfig());
    assert.deepEqual(
      config.sections.map((section) => section.type),
      ["MOMENTS", "SCHEDULE", "ABOUT", "FEED", "VERSES", "DEVOTIONALS", "JOIN"],
    );
    assert.deepEqual(
      config.sections.filter((section) => !section.enabled).map((section) => section.type),
      ["ABOUT"],
    );
    assert.equal(config.hero.layout, "TEXT");
    assert.equal(config.version, 1);
  });

  it("aguenta lixo: null, string e número viram o padrão", () => {
    for (const raw of [null, "x", 42, []]) {
      assert.deepEqual(normalizeLandingConfig(raw), defaultLandingConfig());
    }
  });

  it("respeita a ordem salva, tira tipo desconhecido e duplicado, completa o que falta", () => {
    const config = normalizeLandingConfig({
      sections: [{ type: "JOIN", enabled: true }, { type: "X" }, { type: "JOIN", enabled: false }, "lixo"],
    });
    assert.deepEqual(config.sections[0], { type: "JOIN", enabled: true });
    assert.equal(config.sections.length, LANDING_SECTION_TYPES.length);
    assert.deepEqual(
      config.sections.slice(1).map((section) => section.type),
      ["MOMENTS", "SCHEDULE", "ABOUT", "FEED", "VERSES", "DEVOTIONALS"],
    );
    assert.equal(config.sections.find((section) => section.type === "ABOUT")?.enabled, false);
  });

  it("corta textos longos e trata texto só com espaço como vazio", () => {
    const config = normalizeLandingConfig({
      hero: { title: "a".repeat(100), subtitle: "   " },
      about: { text: "b".repeat(3000), title: "c".repeat(90) },
    });
    assert.equal(config.hero.title?.length, 80);
    assert.equal(config.hero.subtitle, undefined);
    assert.equal(config.about.text?.length, 2000);
    assert.equal(config.about.title?.length, 80);
  });

  it("aceita só cor #RRGGBB", () => {
    assert.equal(normalizeLandingConfig({ theme: { backgroundColor: "red" } }).theme.backgroundColor, undefined);
    assert.equal(normalizeLandingConfig({ theme: { backgroundColor: "#0B1F44" } }).theme.backgroundColor, "#0B1F44");
  });

  it("descarta link perigoso e mantém https e arquivo nosso", () => {
    const url = (imageUrl: string) => normalizeLandingConfig({ hero: { imageUrl } }).hero.imageUrl;
    assert.equal(url("javascript:alert(1)"), undefined);
    assert.equal(url("data:image/png;base64,x"), undefined);
    assert.equal(url("https://x.com/a.png"), "https://x.com/a.png");
    assert.equal(url("/uploads/church/1/landing/a.png"), "/uploads/church/1/landing/a.png");
    assert.equal(
      normalizeLandingConfig({ about: { imageUrl: "javascript:x" } }).about.imageUrl,
      undefined,
    );
  });

  it("botão sem texto, ou LINK sem endereço, some", () => {
    assert.equal(normalizeLandingConfig({ hero: { cta: { kind: "LINK", label: "Ir" } } }).hero.cta, undefined);
    assert.equal(normalizeLandingConfig({ hero: { cta: { kind: "WHATSAPP", label: "" } } }).hero.cta, undefined);
    assert.equal(
      normalizeLandingConfig({ hero: { cta: { kind: "LINK", label: "Ir", url: "javascript:x" } } }).hero.cta,
      undefined,
    );
    assert.deepEqual(normalizeLandingConfig({ hero: { cta: { kind: "WHATSAPP", label: "Fale com a gente" } } }).hero.cta, {
      kind: "WHATSAPP",
      label: "Fale com a gente",
    });
    assert.deepEqual(
      normalizeLandingConfig({ hero: { cta: { kind: "LINK", label: "Ir", url: "https://a.com" } } }).hero.cta,
      { kind: "LINK", label: "Ir", url: "https://a.com" },
    );
  });

  it("estilo de capa desconhecido vira TEXT", () => {
    assert.equal(normalizeLandingConfig({ hero: { layout: "OUTRO" } }).hero.layout, "TEXT");
    assert.equal(normalizeLandingConfig({ hero: { layout: "SPLIT" } }).hero.layout, "SPLIT");
  });

  it("com allowInlineImages, aceita imagem embutida só em campo de imagem", () => {
    const opts = { allowInlineImages: true };
    const png = "data:image/png;base64,AAAA";
    const config = normalizeLandingConfig({ hero: { imageUrl: png }, about: { imageUrl: "blob:http://localhost/1" } }, opts);
    assert.equal(config.hero.imageUrl, png);
    assert.equal(config.about.imageUrl, "blob:http://localhost/1");
    assert.equal(normalizeLandingConfig({ hero: { imageUrl: "data:text/html;base64,AAAA" } }, opts).hero.imageUrl, undefined);
    assert.equal(normalizeLandingConfig({ hero: { imageUrl: "data:image/svg+xml;base64,AAAA" } }, opts).hero.imageUrl, undefined);
    assert.equal(
      normalizeLandingConfig({ hero: { cta: { kind: "LINK", label: "Ir", url: png } } }, opts).hero.cta,
      undefined,
    );
  });

  it("link do botão sem https:// ganha https:// (como o site do rodapé)", () => {
    assert.deepEqual(
      normalizeLandingConfig({ hero: { cta: { kind: "LINK", label: "Site", url: "www.igreja.com.br" } } }).hero.cta,
      { kind: "LINK", label: "Site", url: "https://www.igreja.com.br" },
    );
    assert.equal(
      normalizeLandingConfig({ hero: { cta: { kind: "LINK", label: "Ir", url: "javascript:alert(1)" } } }).hero.cta,
      undefined,
    );
    assert.equal(
      normalizeLandingConfig({ hero: { cta: { kind: "LINK", label: "Ir", url: "texto com espaço" } } }).hero.cta,
      undefined,
    );
  });
});
