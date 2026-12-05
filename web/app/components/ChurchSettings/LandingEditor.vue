<template>
  <div class="landing-editor" :class="{ 'landing-editor--with-preview': showSidePreview }">
    <div class="landing-editor-fields">
      <ChurchSettingsCard title="Capa" description="A primeira coisa que o visitante vê.">
        <p class="editor-label">Estilo da capa</p>
        <div class="layout-options" role="radiogroup" aria-label="Estilo da capa">
          <button
            v-for="option in LAYOUT_OPTIONS"
            :key="option.value"
            type="button"
            role="radio"
            class="layout-option"
            :class="{ active: model.hero.layout === option.value }"
            :aria-checked="model.hero.layout === option.value"
            :disabled="disabled"
            @click="setHero({ layout: option.value })"
          >
            <span class="layout-thumb" :class="`layout-thumb--${option.value.toLowerCase()}`" aria-hidden="true">
              <i /><b /><em />
            </span>
            <strong>{{ option.label }}</strong>
            <small>{{ option.hint }}</small>
          </button>
        </div>

        <ChurchSettingsLandingImageField
          v-if="model.hero.layout !== 'TEXT'"
          class="mt-4"
          label="Foto da capa"
          hint="Uma foto horizontal da igreja ou do culto fica melhor."
          :url="model.hero.imageUrl"
          :disabled="disabled"
          @update:url="setHero({ imageUrl: $event })"
        />

        <v-text-field
          :model-value="model.hero.title ?? ''"
          class="mt-4"
          label="Título"
          :placeholder="churchName"
          :counter="LANDING_LIMITS.heroTitle"
          :maxlength="LANDING_LIMITS.heroTitle"
          variant="outlined"
          color="primary"
          hide-details="auto"
          :disabled="disabled"
          @update:model-value="setHero({ title: $event })"
        />
        <v-textarea
          :model-value="model.hero.subtitle ?? ''"
          class="mt-4"
          label="Frase de boas-vindas"
          placeholder="Ex.: Uma família para você. Venha nos visitar no domingo!"
          :counter="LANDING_LIMITS.heroSubtitle"
          :maxlength="LANDING_LIMITS.heroSubtitle"
          rows="2"
          auto-grow
          variant="outlined"
          color="primary"
          hide-details="auto"
          :disabled="disabled"
          @update:model-value="setHero({ subtitle: $event })"
        />

        <p class="editor-label mt-4">Botão da capa</p>
        <div class="cta-grid">
          <v-select
            :model-value="ctaKind"
            :items="CTA_OPTIONS"
            item-title="label"
            item-value="value"
            label="O botão leva para"
            variant="outlined"
            color="primary"
            hide-details="auto"
            :disabled="disabled"
            @update:model-value="setCta({ kind: $event })"
          />
          <v-text-field
            v-if="ctaKind !== 'NONE'"
            :model-value="ctaDraft.label"
            label="Texto do botão"
            :maxlength="LANDING_LIMITS.ctaLabel"
            variant="outlined"
            color="primary"
            hide-details="auto"
            :disabled="disabled"
            @update:model-value="setCta({ label: $event })"
          />
        </div>
        <v-text-field
          v-if="ctaKind === 'LINK'"
          :model-value="ctaDraft.url"
          class="mt-4"
          label="Link (começando com https://)"
          type="url"
          variant="outlined"
          color="primary"
          hide-details="auto"
          :disabled="disabled"
          @update:model-value="setCta({ url: $event })"
        />
        <p v-if="ctaKind === 'WHATSAPP'" class="settings-hint mt-2 mb-0">
          Usa o WhatsApp de “Contatos e redes”. Sem número lá, o botão não aparece.
        </p>
      </ChurchSettingsCard>

      <ChurchSettingsCard title="Sobre nós" description="Conte a história e o jeito da igreja.">
        <v-text-field
          :model-value="model.about.title ?? ''"
          label="Título"
          placeholder="Sobre nós"
          :maxlength="LANDING_LIMITS.aboutTitle"
          variant="outlined"
          color="primary"
          hide-details="auto"
          :disabled="disabled"
          @update:model-value="setAbout({ title: $event })"
        />
        <v-textarea
          :model-value="model.about.text ?? ''"
          class="mt-4"
          label="Texto"
          placeholder="Quem somos, no que cremos, como é o culto…"
          :counter="LANDING_LIMITS.aboutText"
          :maxlength="LANDING_LIMITS.aboutText"
          rows="4"
          auto-grow
          variant="outlined"
          color="primary"
          hide-details="auto"
          :disabled="disabled"
          @update:model-value="setAbout({ text: $event })"
        />
        <ChurchSettingsLandingImageField
          class="mt-4"
          label="Foto (opcional)"
          :url="model.about.imageUrl"
          :disabled="disabled"
          @update:url="setAbout({ imageUrl: $event })"
        />
        <p class="settings-hint mt-2 mb-0">Ligue o bloco “Sobre nós” abaixo para ele aparecer.</p>
      </ChurchSettingsCard>

      <ChurchSettingsCard
        title="Blocos da página"
        description="Escolha o que aparece e em que ordem. Blocos sem conteúdo ficam escondidos."
      >
        <ol class="section-list">
          <li v-for="(section, index) in model.sections" :key="section.type" class="section-row">
            <div class="section-copy">
              <strong>{{ SECTION_LABELS[section.type].title }}</strong>
              <small>{{ SECTION_LABELS[section.type].hint }}</small>
            </div>
            <div class="section-actions">
              <v-btn
                icon
                variant="text"
                size="small"
                min-width="40"
                min-height="40"
                :disabled="disabled || index === 0"
                :aria-label="`Subir ${SECTION_LABELS[section.type].title}`"
                @click="moveSection(index, -1)"
              >
                <ChevronUp size="18" />
              </v-btn>
              <v-btn
                icon
                variant="text"
                size="small"
                min-width="40"
                min-height="40"
                :disabled="disabled || index === model.sections.length - 1"
                :aria-label="`Descer ${SECTION_LABELS[section.type].title}`"
                @click="moveSection(index, 1)"
              >
                <ChevronDown size="18" />
              </v-btn>
              <v-switch
                :model-value="section.enabled"
                color="primary"
                hide-details
                density="compact"
                :disabled="disabled"
                :aria-label="`Mostrar ${SECTION_LABELS[section.type].title}`"
                @update:model-value="toggleSection(index, Boolean($event))"
              />
            </div>
          </li>
        </ol>
      </ChurchSettingsCard>

      <ChurchSettingsCard title="Fundo da página" description="Deixe em branco para o creme padrão.">
        <div class="d-flex align-center ga-3">
          <v-text-field
            :model-value="model.theme.backgroundColor ?? '#FBF8F3'"
            label="Cor de fundo"
            type="color"
            variant="outlined"
            hide-details="auto"
            :disabled="disabled"
            @update:model-value="setTheme({ backgroundColor: $event })"
          />
          <v-btn
            v-if="model.theme.backgroundColor"
            variant="text"
            class="text-none"
            min-height="44"
            :disabled="disabled"
            @click="setTheme({ backgroundColor: undefined })"
          >
            Usar o padrão
          </v-btn>
        </div>
      </ChurchSettingsCard>

      <v-btn
        v-if="previewUrl && !showSidePreview"
        variant="tonal"
        color="primary"
        class="text-none font-weight-bold mb-6"
        min-height="44"
        block
        @click="previewOpen = true"
      >
        <Eye size="18" class="mr-2" aria-hidden="true" /> Ver prévia
      </v-btn>
    </div>

    <aside v-if="previewUrl && showSidePreview" class="landing-preview" aria-label="Prévia da página">
      <p class="editor-label">Prévia (antes de salvar)</p>
      <iframe ref="sideFrame" :src="previewUrl" title="Prévia da página pública" @load="sendPreview" />
    </aside>

    <UtilsResponsiveOverlay v-model="previewOpen" max-width="520" variant="form">
      <UtilsOverlayCard title="Prévia" subtitle="Como a página fica antes de salvar" :icon="Eye" @close="previewOpen = false">
        <iframe
          ref="overlayFrame"
          class="landing-preview-frame"
          :src="previewUrl"
          title="Prévia da página pública"
          @load="sendPreview"
        />
      </UtilsOverlayCard>
    </UtilsResponsiveOverlay>
  </div>
</template>

<script setup lang="ts">
/** Editor da landing: capa, Sobre nós, blocos e fundo, com prévia ao vivo. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ChevronDown, ChevronUp, Eye } from "lucide-vue-next";
import {
  LANDING_LIMITS,
  type CtaKind,
  type HeroLayout,
  type LandingConfig,
  type LandingSectionType,
} from "../../utils/landingConfig";
import { LANDING_PREVIEW_MESSAGE, LANDING_PREVIEW_READY } from "../../utils/landingPage";

const props = defineProps<{ modelValue: LandingConfig; slug?: string | null; churchName: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: LandingConfig] }>();

const model = computed(() => props.modelValue);
const update = (patch: Partial<LandingConfig>) => emit("update:modelValue", { ...props.modelValue, ...patch });

// Campo vazio volta a ser "não definido" (a página usa o padrão).
const clean = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== ""),
  ) as T;

const setHero = (patch: Partial<LandingConfig["hero"]>) =>
  update({ hero: clean({ ...model.value.hero, ...patch }) as LandingConfig["hero"] });
const setAbout = (patch: Partial<LandingConfig["about"]>) =>
  update({ about: clean({ ...model.value.about, ...patch }) });
const setTheme = (patch: Partial<LandingConfig["theme"]>) =>
  update({ theme: clean({ ...model.value.theme, ...patch }) });

const LAYOUT_OPTIONS: { value: HeroLayout; label: string; hint: string }[] = [
  { value: "TEXT", label: "Só texto", hint: "Limpa, com o nome em destaque" },
  { value: "SPLIT", label: "Texto e foto", hint: "Foto ao lado do texto" },
  { value: "FULL_PHOTO", label: "Foto inteira", hint: "Foto de fundo na capa toda" },
];

const CTA_OPTIONS: { value: CtaKind | "NONE"; label: string }[] = [
  { value: "NONE", label: "Padrão (ver próximos cultos)" },
  { value: "SCHEDULE", label: "Próximos cultos" },
  { value: "WHATSAPP", label: "WhatsApp da igreja" },
  { value: "LINK", label: "Um link (site, formulário…)" },
];

// O botão só é salvo completo; enquanto edita, guardamos o rascunho aqui.
const ctaDraft = ref<{ kind: CtaKind | "NONE"; label: string; url: string }>({
  kind: "NONE",
  label: "",
  url: "",
});
watch(
  () => model.value.hero.cta,
  (cta) => {
    if (cta) ctaDraft.value = { kind: cta.kind, label: cta.label, url: cta.url ?? "" };
  },
  { immediate: true },
);
const ctaKind = computed(() => ctaDraft.value.kind);
const DEFAULT_CTA_LABEL: Record<CtaKind, string> = {
  SCHEDULE: "Ver próximos cultos",
  WHATSAPP: "Fale com a gente",
  LINK: "Saiba mais",
};
const setCta = (patch: Partial<typeof ctaDraft.value>) => {
  const next = { ...ctaDraft.value, ...patch };
  if (patch.kind && patch.kind !== "NONE" && !next.label.trim()) next.label = DEFAULT_CTA_LABEL[patch.kind];
  ctaDraft.value = next;
  const complete = next.kind !== "NONE" && next.label.trim() && (next.kind !== "LINK" || next.url.trim());
  setHero({
    cta: complete
      ? { kind: next.kind as CtaKind, label: next.label.trim(), ...(next.kind === "LINK" ? { url: next.url.trim() } : {}) }
      : undefined,
  });
};

const SECTION_LABELS: Record<LandingSectionType, { title: string; hint: string }> = {
  MOMENTS: { title: "Momentos da igreja", hint: "Fotos e publicações do mural" },
  SCHEDULE: { title: "Próximos cultos", hint: "Os cultos fixos da semana" },
  ABOUT: { title: "Sobre nós", hint: "O texto e a foto acima" },
  FEED: { title: "Avisos, palavras e orações", hint: "O que a liderança publica" },
  VERSES: { title: "Versículos", hint: "Versículos publicados" },
  DEVOTIONALS: { title: "Devocionais", hint: "Devocionais publicados" },
  JOIN: { title: "Participe pelo app", hint: "Convite para entrar no app" },
};

const moveSection = (index: number, direction: -1 | 1) => {
  const sections = [...model.value.sections];
  const target = index + direction;
  if (target < 0 || target >= sections.length) return;
  [sections[index], sections[target]] = [sections[target]!, sections[index]!];
  update({ sections });
};
const toggleSection = (index: number, enabled: boolean) =>
  update({ sections: model.value.sections.map((section, i) => (i === index ? { ...section, enabled } : section)) });

// ---- prévia ao vivo
const previewUrl = computed(() => (props.slug ? `/c/${props.slug}?preview=1` : ""));
const previewOpen = ref(false);
const sideFrame = ref<HTMLIFrameElement | null>(null);
const overlayFrame = ref<HTMLIFrameElement | null>(null);
const wide = ref(false);
const showSidePreview = computed(() => wide.value);

let media: MediaQueryList | null = null;
const syncWide = () => (wide.value = Boolean(media?.matches));
// A prévia avisa quando está pronta; aí mandamos o rascunho atual.
const onFrameReady = (event: MessageEvent) => {
  if (event.origin !== window.location.origin) return;
  if ((event.data as { type?: unknown } | null)?.type === LANDING_PREVIEW_READY) sendPreview();
};

onMounted(() => {
  media = window.matchMedia("(min-width: 1280px)");
  syncWide();
  media.addEventListener("change", syncWide);
  window.addEventListener("message", onFrameReady);
});
onBeforeUnmount(() => {
  media?.removeEventListener("change", syncWide);
  window.removeEventListener("message", onFrameReady);
});

const sendPreview = () => {
  const message = { type: LANDING_PREVIEW_MESSAGE, config: JSON.parse(JSON.stringify(props.modelValue)) };
  for (const frame of [sideFrame.value, overlayFrame.value]) {
    frame?.contentWindow?.postMessage(message, window.location.origin);
  }
};
let timer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => props.modelValue,
  () => {
    clearTimeout(timer);
    timer = setTimeout(sendPreview, 250);
  },
  { deep: true },
);
onBeforeUnmount(() => clearTimeout(timer));
</script>

<style scoped>
.landing-editor--with-preview {
  align-items: start;
  display: grid;
  gap: 24px;
  grid-template-columns: minmax(0, 1fr) 420px;
}

.editor-label {
  color: var(--app-color-text-muted);
  font-size: 0.8125rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  margin: 0 0 8px;
}

.settings-hint {
  color: var(--app-color-text-muted);
  font-size: 0.9375rem;
}

.layout-options {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.layout-option {
  background: transparent;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  cursor: pointer;
  display: grid;
  gap: 4px;
  padding: 10px;
  text-align: left;
}

.layout-option.active {
  border-color: rgb(var(--v-theme-primary));
  box-shadow: 0 0 0 2px rgba(var(--v-theme-primary), 0.25);
}

.layout-option small {
  color: var(--app-color-text-muted);
  font-size: 0.75rem;
}

.layout-thumb {
  background: #f3efe7;
  border-radius: 8px;
  display: grid;
  gap: 4px;
  height: 64px;
  margin-bottom: 6px;
  overflow: hidden;
  padding: 10px;
  position: relative;
}

.layout-thumb i,
.layout-thumb b {
  background: #3b3a36;
  border-radius: 3px;
  display: block;
  height: 8px;
  width: 70%;
}

.layout-thumb b {
  height: 5px;
  opacity: 0.45;
  width: 50%;
}

.layout-thumb em {
  display: none;
}

.layout-thumb--split em {
  background: linear-gradient(135deg, #8aa2c8, #4e6a9c);
  border-radius: 6px;
  display: block;
  inset: 8px 8px 8px auto;
  position: absolute;
  width: 38%;
}

.layout-thumb--split i,
.layout-thumb--split b {
  width: 40%;
}

.layout-thumb--full_photo {
  background: linear-gradient(135deg, #4e6a9c, #1f2c48);
}

.layout-thumb--full_photo i,
.layout-thumb--full_photo b {
  background: #fff;
}

.cta-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
}

.section-list {
  display: grid;
  gap: 8px;
  list-style: none;
  margin: 0;
  padding: 0;
}

.section-row {
  align-items: center;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 10px;
  display: flex;
  gap: 12px;
  justify-content: space-between;
  padding: 6px 6px 6px 14px;
}

.section-copy {
  display: grid;
  min-width: 0;
}

.section-copy small {
  color: var(--app-color-text-muted);
}

.section-actions {
  align-items: center;
  display: flex;
  flex-shrink: 0;
}

.landing-preview {
  position: sticky;
  top: 16px;
}

.landing-preview iframe,
.landing-preview-frame {
  background: #fff;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 14px;
  display: block;
  height: min(78vh, 820px);
  width: 100%;
}

@media (max-width: 600px) {
  .layout-options {
    grid-template-columns: 1fr;
  }

  .layout-option {
    align-items: center;
    grid-template-columns: 72px 1fr;
  }

  .layout-option .layout-thumb {
    grid-row: span 2;
    height: 48px;
    margin: 0;
  }
}
</style>
