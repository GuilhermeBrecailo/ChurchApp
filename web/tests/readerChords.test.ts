import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { normalizeTransposeSteps, resolveReaderChords } from "../app/utils/readerChords.ts";

const song = {
  metadata: {
    key: "G",
    chords: "G  D\nVem louvar",
    keyboardChords: "G/B  C",
  },
};

describe("tom por músico: qual cifra e em que tom", () => {
  it("sem nada salvo mostra a cifra oficial no tom oficial", () => {
    const result = resolveReaderChords({ song, steps: 0 });
    assert.equal(result.text, "G  D\nVem louvar");
    assert.equal(result.key, "G");
  });

  it("transpõe a cifra oficial pelo deslocamento do músico", () => {
    const result = resolveReaderChords({ song, steps: 2 });
    assert.equal(result.text, "A  E\nVem louvar");
    assert.equal(result.key, "A");
    assert.equal(result.originalKey, "G");
  });

  it("tecladista com cifra de teclado usa ela, a partir do tom oficial", () => {
    const result = resolveReaderChords({ song, steps: 2, keyboard: true, personalChords: "X", personalKey: "D" });
    assert.equal(result.text, "A/C#  D");
    assert.equal(result.key, "A");
  });

  it("cifra pessoal parte do Meu tom", () => {
    const result = resolveReaderChords({ song, steps: 1, personalChords: "D  A", personalKey: "D" });
    assert.equal(result.text, "D#  A#");
    assert.equal(result.key, "D#");
    assert.equal(result.originalKey, "D");
  });

  it("cifra pessoal sem Meu tom parte do tom oficial", () => {
    const result = resolveReaderChords({ song, steps: 0, personalChords: "G  C" });
    assert.equal(result.key, "G");
    assert.equal(result.text, "G  C");
  });

  it("música sem tom cadastrado ainda transpõe, só não mostra o tom", () => {
    const result = resolveReaderChords({ song: { metadata: { chords: "C  F" } }, steps: 2 });
    assert.equal(result.text, "D  G");
    assert.equal(result.key, "");
  });

  it("sem cifra devolve vazio", () => {
    assert.equal(resolveReaderChords({ song: { metadata: null }, steps: 3 }).text, "");
  });
});

describe("tom por músico: deslocamento salvo", () => {
  it("fica sempre entre 0 e 11", () => {
    assert.equal(normalizeTransposeSteps(-1), 11);
    assert.equal(normalizeTransposeSteps(12), 0);
    assert.equal(normalizeTransposeSteps(14), 2);
    assert.equal(normalizeTransposeSteps(5), 5);
  });

  it("valor inválido vira 0", () => {
    assert.equal(normalizeTransposeSteps(undefined), 0);
    assert.equal(normalizeTransposeSteps(null), 0);
    assert.equal(normalizeTransposeSteps("3"), 0);
    assert.equal(normalizeTransposeSteps(1.5), 0);
    assert.equal(normalizeTransposeSteps(Number.NaN), 0);
  });
});
