/**
 * Selects no celular: ao tocar num v-select / v-autocomplete / v-combobox (ou
 * quando o teclado sobe/desce com ele aberto), rola o contêiner para o campo
 * ficar à vista e com espaço para a lista embaixo. Sem isso o menu abria por
 * cima do campo ou ficava atrás do teclado. Detalhes em utils/selectMenuProps.
 */
import {
  scrollDeltaForSelectMenu,
  selectMenuMaxHeight,
} from "~/utils/selectMenuProps";

const FIELD_SELECTOR = ".v-select, .v-autocomplete, .v-combobox";
const NARROW_QUERY = "(max-width: 959.98px)";

function isScrollable(el: HTMLElement) {
  const { overflowY } = getComputedStyle(el);
  return /(auto|scroll|overlay)/.test(overflowY) && el.scrollHeight > el.clientHeight + 1;
}

function findScrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (isScrollable(node)) return node;
  }
  return null;
}

function visibleArea() {
  const vv = window.visualViewport;
  if (!vv) return { top: 0, bottom: window.innerHeight };
  return { top: vv.offsetTop, bottom: vv.offsetTop + vv.height };
}

function isFieldActive(field: HTMLElement) {
  return field.matches(":focus-within") || !!field.querySelector('[aria-expanded="true"]');
}

const LIMITED_CLASS = "app-select-menu-limited";
const MAX_VAR = "--app-select-menu-max";

export default defineNuxtPlugin(() => {
  const narrow = window.matchMedia(NARROW_QUERY);
  const coarse = window.matchMedia("(pointer: coarse)");
  const enabled = () => narrow.matches || coarse.matches;

  let activeField: HTMLElement | null = null;
  let frame = 0;

  function ensureRoom(field: HTMLElement) {
    if (!field.isConnected) return;
    const rect = field.getBoundingClientRect();
    const area = visibleArea();
    const delta = scrollDeltaForSelectMenu({
      fieldTop: rect.top,
      fieldBottom: rect.bottom,
      visibleTop: area.top,
      visibleBottom: area.bottom,
    });
    if (Math.abs(delta) < 4) return;

    const parent = findScrollParent(field);
    if (parent) parent.scrollBy({ top: delta });
    else window.scrollBy({ top: delta });
  }

  /**
   * Limita a altura do menu ao maior lado livre (em cima ou embaixo do campo).
   * Sem isso, quando a lista inteira não cabe em nenhum dos lados o Vuetify a
   * empurra por cima do próprio campo. Com a altura limitada ela cabe de um
   * lado e o Vuetify escolhe o lado certo sozinho.
   */
  function limitMenu(field: HTMLElement) {
    const root = document.documentElement;
    const rect = field.getBoundingClientRect();
    const area = visibleArea();
    const max = selectMenuMaxHeight({
      fieldTop: rect.top,
      fieldBottom: rect.bottom,
      visibleTop: area.top,
      visibleBottom: area.bottom,
    });
    const previous = root.style.getPropertyValue(MAX_VAR);
    root.style.setProperty(MAX_VAR, `${max}px`);
    root.classList.add(LIMITED_CLASS);
    // O Vuetify só reposiciona o menu em resize/scroll: avisa que a altura mudou.
    if (previous !== `${max}px`) window.dispatchEvent(new Event("resize"));
  }

  function release() {
    document.documentElement.classList.remove(LIMITED_CLASS);
    document.documentElement.style.removeProperty(MAX_VAR);
  }

  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (activeField && isFieldActive(activeField)) {
        ensureRoom(activeField);
        limitMenu(activeField);
      } else if (activeField) {
        activeField = null;
        release();
      }
    });
  }

  function remember(event: Event) {
    if (!enabled() || !(event.target instanceof Element)) return;
    const field = event.target.closest<HTMLElement>(FIELD_SELECTOR);
    if (!field) return;
    activeField = field;
    // O toque abre o menu na hora; rolar antes evita ele "pular" depois.
    ensureRoom(field);
    limitMenu(field);
    // O teclado leva uns 300ms para subir; o resize do visualViewport cobre o
    // resto, este é só um reforço para navegadores que não o disparam.
    window.setTimeout(schedule, 350);
  }

  document.addEventListener("pointerdown", remember, { capture: true, passive: true });
  document.addEventListener("focusin", remember, { capture: true });
  // Menu fechado e foco fora do campo: devolve a altura normal dos menus.
  document.addEventListener("focusout", () => window.setTimeout(schedule, 250), { capture: true });
  window.visualViewport?.addEventListener("resize", schedule, { passive: true });
});
