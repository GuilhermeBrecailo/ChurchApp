import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { scrollDeltaForSelectMenu, selectMenuMaxHeight } from "../app/utils/selectMenuProps";

// Celular de 664px de altura; teclado de ~300px deixa 364px visíveis.
const FULL = { visibleTop: 0, visibleBottom: 664 };
const KEYBOARD = { visibleTop: 0, visibleBottom: 364 };

describe("espaço para o menu do select no celular", () => {
  it("não rola quando a lista já cabe embaixo do campo", () => {
    assert.equal(scrollDeltaForSelectMenu({ ...FULL, fieldTop: 200, fieldBottom: 256 }), 0);
  });

  it("sobe o campo só o necessário para a lista caber", () => {
    // Campo termina em 500: faltam 500 + 232 + 12 - 664 = 80px.
    assert.equal(scrollDeltaForSelectMenu({ ...FULL, fieldTop: 444, fieldBottom: 500 }), 80);
  });

  it("com o teclado aberto leva o campo para perto do topo", () => {
    // Campo em 200–256 não deixa espaço: sobe até o topo útil (80px), não além.
    assert.equal(scrollDeltaForSelectMenu({ ...KEYBOARD, fieldTop: 200, fieldBottom: 256 }), 120);
  });

  it("campo escondido atrás do teclado sobe até o topo útil", () => {
    assert.equal(scrollDeltaForSelectMenu({ ...KEYBOARD, fieldTop: 420, fieldBottom: 476 }), 340);
  });

  it("campo acima da área visível desce o conteúdo", () => {
    assert.equal(scrollDeltaForSelectMenu({ ...FULL, fieldTop: -40, fieldBottom: 16 }), -52);
  });

  it("não empurra o campo para baixo do cabeçalho fixo", () => {
    // Já está no topo útil: mesmo sem espaço para a lista, não rola mais.
    assert.equal(scrollDeltaForSelectMenu({ ...KEYBOARD, fieldTop: 70, fieldBottom: 126 }), 0);
  });
});

describe("altura do menu do select", () => {
  it("mantém a altura normal quando há espaço", () => {
    assert.equal(
      selectMenuMaxHeight({ ...FULL, fieldTop: 200, fieldBottom: 256 }),
      280,
    );
  });

  it("encolhe para o maior lado livre com o teclado aberto", () => {
    // Campo em 80–128, visível até 364: embaixo sobram 364 - 128 - 4 - 8 = 224.
    assert.equal(selectMenuMaxHeight({ ...KEYBOARD, fieldTop: 80, fieldBottom: 128 }), 224);
  });

  it("usa o lado de cima quando é o maior", () => {
    // Campo em 500–548 de 664: em cima sobram 500 - 4 - 8 = 488 (limitado a 280).
    assert.equal(selectMenuMaxHeight({ ...FULL, fieldTop: 500, fieldBottom: 548 }), 280);
    // Campo em 250–298 de 364 visíveis: em cima 238, embaixo 54 → 238.
    assert.equal(selectMenuMaxHeight({ ...KEYBOARD, fieldTop: 250, fieldBottom: 298 }), 238);
  });

  it("nunca fica menor que 3 opções", () => {
    assert.equal(selectMenuMaxHeight({ ...KEYBOARD, fieldTop: 60, fieldBottom: 340 }), 132);
  });
});
