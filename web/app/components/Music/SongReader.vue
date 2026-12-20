<template>
  <v-card v-if="song" class="song-reader" elevation="0">
    <div class="song-reader-header">
      <div class="min-w-0">
        <p v-if="position" class="song-reader-position mb-1">{{ position }}</p>
        <h2 class="song-reader-title mb-0">{{ song.title }}</h2>
        <p v-if="song.metadata?.artist" class="song-reader-artist mb-0">
          {{ song.metadata.artist }}
        </p>
      </div>

      <div class="song-reader-header-actions">
        <v-btn
          icon
          variant="tonal"
          color="primary"
          size="small"
          aria-label="Editar minha cifra"
          @click="emit('edit-personal-chords')"
        >
          <v-icon size="18">mdi-pencil-outline</v-icon>
        </v-btn>

        <v-menu
          v-model="isControlsOpen"
          :close-on-content-click="false"
          location="bottom end"
        >
          <template #activator="{ props: menuProps }">
            <v-btn
              v-bind="menuProps"
              icon
              variant="tonal"
              color="primary"
              size="small"
              aria-label="Controles de velocidade e tom"
            >
              <SlidersHorizontal size="18" />
            </v-btn>
          </template>

          <v-card class="song-reader-controls-card app-surface" min-width="288" elevation="0">
            <v-card-text class="pa-4">
              <template v-if="tab === 'chords'">
                <p class="song-reader-control-label mb-2">Meu tom</p>
                <v-select
                  :model-value="selectedKey"
                  :items="keyOptions"
                  :disabled="!baseKey"
                  :hint="baseKey ? 'Só você vê a cifra neste tom.' : 'Cadastre o tom da música para escolher por aqui'"
                  persistent-hint
                  label="Trocar para"
                  variant="outlined"
                  density="compact"
                  color="primary"
                  hide-details="auto"
                  class="mb-4"
                  @update:model-value="applyKey"
                />

                <p class="song-reader-control-label mb-2">Instrumento</p>
                <v-btn-toggle
                  v-model="instrument"
                  density="compact"
                  mandatory
                  class="song-reader-instrument mb-4"
                >
                  <v-btn value="auto" size="small" class="text-none">Auto</v-btn>
                  <v-btn value="default" size="small" class="text-none">Cordas</v-btn>
                  <v-btn value="keyboard" size="small" class="text-none">Teclado</v-btn>
                </v-btn-toggle>
              </template>

              <p class="song-reader-control-label mb-1">Rolagem automática</p>
              <span class="text-caption text-grey-darken-1">{{ scrollSpeedLabel }}</span>
              <v-slider
                v-model="scrollSpeed"
                min="0"
                max="80"
                step="4"
                density="compact"
                color="primary"
                hide-details
                class="mt-1"
              />
            </v-card-text>
          </v-card>
        </v-menu>

        <v-btn
          icon
          variant="text"
          color="grey-darken-1"
          size="small"
          aria-label="Fechar"
          @click="emit('close')"
        >
          <v-icon size="22">mdi-close</v-icon>
        </v-btn>
      </div>
    </div>

    <div class="song-reader-toolbar">
      <v-tabs
        v-model="tab"
        color="primary"
        density="compact"
        class="song-reader-tabs"
      >
        <v-tab value="lyrics" class="text-none">Letra</v-tab>
        <v-tab value="chords" class="text-none">Cifra</v-tab>
      </v-tabs>

      <div class="song-reader-chips">
        <v-chip v-if="currentKeyChip && tab !== 'chords'" size="small" variant="tonal" color="orange-darken-3">
          {{ currentKeyChip }}
        </v-chip>
        <v-chip v-if="song.metadata?.bpm" size="small" variant="tonal">
          {{ song.metadata.bpm }} BPM
        </v-chip>
      </div>
    </div>

    <div v-if="tab === 'chords'" class="song-reader-keybar">
      <span class="song-reader-keybar-label">Meu tom</span>
      <MusicKeyStepper
        :current-key="currentKey"
        :original-key="baseKey"
        :steps="transposeSteps"
        @change="setTransposeSteps"
      />
    </div>

    <div class="song-reader-text-wrap">
      <MusicSongTextRenderer
        ref="songTextRenderer"
        class="song-reader-text"
        :mode="tab === 'chords' ? 'chords' : 'lyrics'"
        :text="readerText"
        :empty-text="tab === 'chords' ? 'Cifra não cadastrada.' : 'Letra não cadastrada.'"
        :auto-scroll="scrollSpeed > 0"
        :scroll-speed="effectiveScrollSpeed"
      />
      <MusicAutoScrollButton :state="autoScrollState" @toggle="toggleAutoScroll" />
    </div>

    <div v-if="$slots.extra" class="song-reader-extra">
      <slot name="extra" />
    </div>

    <div v-if="hasPrev || hasNext" class="song-reader-nav">
      <v-btn
        variant="tonal"
        color="primary"
        class="text-none"
        :disabled="!hasPrev"
        @click="emit('prev')"
      >
        <ChevronLeft size="18" class="mr-1" /> Anterior
      </v-btn>
      <v-btn
        variant="flat"
        color="primary"
        class="text-none"
        :disabled="!hasNext"
        @click="emit('next')"
      >
        Próxima <ChevronRight size="18" class="ml-1" />
      </v-btn>
    </div>
  </v-card>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-vue-next";
import { normalizeTransposeSteps, resolveReaderChords } from "../../utils/readerChords";

export type SongReaderSong = {
  id: string;
  title: string;
  metadata?: {
    artist?: string;
    key?: string;
    bpm?: string;
    notes?: string;
    lyrics?: string;
    chords?: string;
    keyboardChords?: string;
  } | null;
};

const props = withDefaults(
  defineProps<{
    song: SongReaderSong | null;
    /** Rótulo de posição na playlist, ex "2 de 5". */
    position?: string;
    hasPrev?: boolean;
    hasNext?: boolean;
    tab?: "lyrics" | "chords";
    /** Cifra pessoal do usuário: quando existe, prevalece sobre a oficial. */
    personalChords?: string;
    personalKey?: string;
    /** Tom do músico em semitons (0..11), salvo por pessoa e música. */
    transposeSteps?: number;
    /** Usado pelo modo "auto" do seletor de instrumento. */
    keyboardAssignment?: boolean;
  }>(),
  {
    position: "",
    hasPrev: false,
    hasNext: false,
    tab: "lyrics",
    personalChords: "",
    personalKey: "",
    transposeSteps: 0,
    keyboardAssignment: false,
  },
);

const emit = defineEmits<{
  close: [];
  prev: [];
  next: [];
  "update:tab": [value: "lyrics" | "chords"];
  "edit-personal-chords": [];
  "update:transposeSteps": [value: number];
}>();

const tab = ref<"lyrics" | "chords">(props.tab);
const instrument = ref<"auto" | "default" | "keyboard">("auto");
const scrollSpeed = ref(0);
const isControlsOpen = ref(false);
// O template ref desembrulha os refs expostos: isPaused chega como boolean.
const songTextRenderer = ref<{
  isPaused: boolean;
  pause: () => void;
  resume: () => void;
} | null>(null);
// Botao flutuante unico: um toque inicia a rolagem na ultima velocidade usada
// (ou na padrao), outro pausa, outro retoma. Rolar a mao nao pausa.
const DEFAULT_SCROLL_SPEED = 24;
let lastScrollSpeed = DEFAULT_SCROLL_SPEED;
watch(scrollSpeed, (speed) => {
  if (speed > 0) lastScrollSpeed = speed;
});
const autoScrollState = computed<"idle" | "running" | "paused">(() => {
  if (scrollSpeed.value <= 0) return "idle";
  return songTextRenderer.value?.isPaused === true ? "paused" : "running";
});
const toggleAutoScroll = () => {
  if (autoScrollState.value === "idle") {
    scrollSpeed.value = lastScrollSpeed;
  } else if (autoScrollState.value === "running") {
    songTextRenderer.value?.pause();
  } else {
    songTextRenderer.value?.resume();
  }
};
// Tom do músico: vem salvo de fora (por pessoa e música). O valor local deixa
// o +/- responder na hora, sem esperar o servidor.
const transposeSteps = ref(normalizeTransposeSteps(props.transposeSteps));
watch(
  () => props.transposeSteps,
  (value) => {
    transposeSteps.value = normalizeTransposeSteps(value);
  },
);
const setTransposeSteps = (steps: number) => {
  transposeSteps.value = normalizeTransposeSteps(steps);
  emit("update:transposeSteps", transposeSteps.value);
};

watch(
  () => props.tab,
  (value) => {
    tab.value = value;
  },
);

watch(tab, (value) => emit("update:tab", value));

const keyOptions = SONG_KEY_OPTIONS;


const useKeyboardChords = computed(
  () =>
    instrument.value === "keyboard" ||
    (instrument.value === "auto" && props.keyboardAssignment),
);

const chordSheet = computed(() =>
  resolveReaderChords({
    song: props.song ?? { metadata: null },
    steps: transposeSteps.value,
    keyboard: useKeyboardChords.value,
    personalChords: props.personalChords,
    personalKey: props.personalKey,
  }),
);

const baseKey = computed(() => chordSheet.value.originalKey);

const readerText = computed(() => {
  if (!props.song) return "";

  if (tab.value === "chords") return chordSheet.value.text;

  return props.song.metadata?.lyrics || "";
});

const currentKey = computed(() => chordSheet.value.key);

const selectedKey = computed(() => currentKey.value || null);

const currentKeyChip = computed(() => {
  if (tab.value !== "chords") {
    return props.song?.metadata?.key ? `Tom ${songKeyLabel(props.song.metadata.key)}` : "";
  }

  return currentKey.value ? `Tom ${songKeyLabel(currentKey.value)}` : "";
});

const scrollSpeedLabel = computed(() =>
  scrollSpeed.value > 0
    ? `Velocidade ${Math.round(scrollSpeed.value)}`
    : "Rolagem pausada",
);

// O slider vai de 0 a 80 em passos lineares, mas rolagem de letra "sentida"
// não é linear: os primeiros passos precisam ficar bem devagar (pra dar pra
// ler junto) e os últimos precisam acelerar de verdade, senão de 60 pra 80
// parece que "quase não muda" (só +33%). Curva quadrática: mesmo intervalo
// no slider representa um salto de velocidade cada vez maior conforme sobe.
const SCROLL_SPEED_SLIDER_MAX = 80;
const SCROLL_SPEED_FLOOR_PX_PER_SEC = 4;
const SCROLL_SPEED_CEILING_PX_PER_SEC = 220;

const effectiveScrollSpeed = computed(() => {
  if (scrollSpeed.value <= 0) return 0;

  const normalized = Math.min(1, scrollSpeed.value / SCROLL_SPEED_SLIDER_MAX);
  const curved = normalized * normalized;

  return (
    SCROLL_SPEED_FLOOR_PX_PER_SEC +
    curved * (SCROLL_SPEED_CEILING_PX_PER_SEC - SCROLL_SPEED_FLOOR_PX_PER_SEC)
  );
});

const applyKey = (value: string | null) => {
  if (!value || !baseKey.value) return;

  setTransposeSteps(songKeyDistance(baseKey.value, value));
};

defineExpose({ tab });
</script>

<style scoped>
.song-reader {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  border-radius: 0;
  background: var(--app-color-surface);
}

.song-reader-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: max(14px, env(safe-area-inset-top)) 18px 10px;
  border-bottom: 1px solid var(--app-color-border);
}

.song-reader-header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.song-reader-position {
  color: var(--app-color-accent);
  font-size: 0.8125rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.song-reader-title {
  color: var(--app-color-text);
  font-size: 1.12rem;
  font-weight: 800;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.song-reader-artist {
  color: var(--app-color-text-soft);
  font-size: 0.82rem;
  font-weight: 600;
}

.song-reader-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 12px;
  border-bottom: 1px solid var(--app-color-border);
}

.song-reader-tabs {
  flex: 0 1 auto;
}

.song-reader-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.song-reader-control-label {
  color: var(--app-color-text-soft);
  font-size: 0.8125rem;
  font-weight: 800;
}

.song-reader-instrument {
  width: 100%;
}

.song-reader-keybar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 18px;
  border-bottom: 1px solid var(--app-color-border);
}

.song-reader-keybar-label {
  color: var(--app-color-text-muted, inherit);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.song-reader-text-wrap {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
}

.song-reader-text {
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  border: 0;
  border-radius: 0;
  font-size: 1.25rem;
  line-height: 1.85;
  padding: 20px;
}

.song-reader-extra {
  border-top: 1px solid var(--app-color-border);
  padding: 12px 18px;
}

.song-reader-extra :deep(.song-viewer-notes) {
  margin: 0;
  color: var(--app-color-text-muted) !important;
  line-height: 1.5;
}

.song-reader-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-top: 1px solid var(--app-color-border);
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
}

@media (max-width: 420px) {
  .song-reader-header {
    gap: 8px;
    padding-inline: 14px;
  }

  .song-reader-title {
    font-size: 1.02rem;
  }

  .song-reader-header-actions {
    flex-shrink: 0;
  }

  .song-reader-text {
    font-size: 1.15rem;
    padding: 16px 10px;
  }

  .song-reader-toolbar {
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    padding-bottom: 8px;
  }

  .song-reader-chips {
    justify-content: flex-start;
  }
}

</style>
