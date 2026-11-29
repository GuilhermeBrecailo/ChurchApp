/**
 * Menus de v-select / v-autocomplete / v-combobox no celular.
 *
 * O Vuetify já recorta o menu pela área visível (visualViewport, que encolhe
 * quando o teclado sobe) e vira para cima quando falta espaço embaixo. O que
 * ele não faz é abrir espaço: com o campo perto do teclado, nem em cima nem
 * embaixo cabe a lista e o menu acaba por cima do próprio campo ou escondido
 * atrás do teclado. O plugin `selectMenuViewport.client.ts` rola o campo para
 * dar esse espaço; aqui ficam as medidas compartilhadas por ele e pelos menus.
 */

/** Props de menu comuns: lista curta, uma folga entre campo e lista e margem
 * menor nas bordas (o padrão do Vuetify é 12px, o que em telas estreitas
 * "come" uma parte da lista). */
export const selectMenuProps = {
  maxHeight: 280,
  offset: 4,
  viewportMargin: 8,
} as const;

/** Espaço livre que queremos abaixo do campo: ~5 opções de 44px. */
export const SELECT_MENU_ROOM = 232;

/** Distância mínima entre a borda visível e o campo ao rolar. */
export const SELECT_MENU_MARGIN = 12;

/** Quanto do topo visível reservamos (cabeçalho fixo da folha/tela) ao subir
 * o campo para abrir espaço. */
export const SELECT_MENU_TOP_INSET = 80;

export interface SelectMenuRoomInput {
  fieldTop: number;
  fieldBottom: number;
  visibleTop: number;
  visibleBottom: number;
  menuRoom?: number;
  margin?: number;
  topInset?: number;
}

/**
 * Quantos pixels rolar o contêiner (positivo = para baixo, conteúdo sobe) para
 * o campo ficar visível e com espaço para a lista embaixo. 0 = nada a fazer.
 */
export function scrollDeltaForSelectMenu({
  fieldTop,
  fieldBottom,
  visibleTop,
  visibleBottom,
  menuRoom = SELECT_MENU_ROOM,
  margin = SELECT_MENU_MARGIN,
  topInset = SELECT_MENU_TOP_INSET,
}: SelectMenuRoomInput): number {
  // Campo acima da área visível: desce o conteúdo até ele voltar para dentro.
  if (fieldTop < visibleTop + margin) return fieldTop - (visibleTop + margin);

  // Campo escondido embaixo (atrás do teclado): sobe até o topo útil.
  if (fieldBottom > visibleBottom - margin) {
    return Math.max(0, fieldTop - (visibleTop + topInset));
  }

  // Campo visível: só sobe o necessário para a lista caber embaixo, sem
  // empurrar o campo para debaixo do cabeçalho.
  const missing = fieldBottom + menuRoom + margin - visibleBottom;
  if (missing <= 0) return 0;
  return Math.min(missing, Math.max(0, fieldTop - (visibleTop + topInset)));
}

export interface SelectMenuHeightInput {
  fieldTop: number;
  fieldBottom: number;
  visibleTop: number;
  visibleBottom: number;
  /** Altura máxima normal do menu (a mesma de `selectMenuProps.maxHeight`). */
  base?: number;
  /** Mínimo: ~3 opções de 44px; abaixo disso não adianta encolher mais. */
  min?: number;
  offset?: number;
  margin?: number;
}

/**
 * Altura máxima para o menu caber inteiro em cima ou embaixo do campo (o lado
 * com mais espaço), dentro da área visível. Nunca passa de `base`.
 */
export function selectMenuMaxHeight({
  fieldTop,
  fieldBottom,
  visibleTop,
  visibleBottom,
  base = selectMenuProps.maxHeight,
  min = 132,
  offset = selectMenuProps.offset,
  margin = selectMenuProps.viewportMargin,
}: SelectMenuHeightInput): number {
  const below = visibleBottom - fieldBottom - offset - margin;
  const above = fieldTop - visibleTop - offset - margin;
  return Math.round(Math.min(base, Math.max(min, below, above)));
}
