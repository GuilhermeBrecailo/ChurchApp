<template>
  <div class="key-stepper" role="group" aria-label="Meu tom">
    <v-btn
      icon
      variant="tonal"
      color="grey-darken-1"
      size="x-small"
      aria-label="Meio tom abaixo"
      @click="emit('change', steps - 1)"
    >
      <v-icon size="16">mdi-minus</v-icon>
    </v-btn>

    <span class="key-stepper-label text-orange-darken-3" aria-live="polite">{{ label }}</span>

    <v-btn
      icon
      variant="tonal"
      color="grey-darken-1"
      size="x-small"
      aria-label="Meio tom acima"
      @click="emit('change', steps + 1)"
    >
      <v-icon size="16">mdi-plus</v-icon>
    </v-btn>

    <v-btn
      v-if="steps !== 0"
      variant="text"
      color="primary"
      size="x-small"
      class="text-none key-stepper-reset"
      :aria-label="originalKey ? `Voltar ao tom original, ${originalLabel}` : 'Voltar ao tom original'"
      @click="emit('change', 0)"
    >
      Original<template v-if="originalKey"> ({{ originalLabel }})</template>
    </v-btn>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { songKeyLabel } from "../../../composables/useSongChords";

/**
 * Tom do músico: −/+ meio tom, só para quem está lendo. Sem tom cadastrado
 * mostra o deslocamento ("+2"), porque a cifra transpõe do mesmo jeito.
 */
const props = defineProps<{
  /** Tom exibido (já transposto); vazio quando a música não tem tom. */
  currentKey: string;
  originalKey: string;
  steps: number;
}>();

const emit = defineEmits<{ change: [steps: number] }>();

const originalLabel = computed(() => songKeyLabel(props.originalKey));

const label = computed(() => {
  if (props.currentKey) return `Tom ${songKeyLabel(props.currentKey)}`;
  if (!props.steps) return "Tom original";
  // Guardado como 0..11; mostra o caminho mais curto (+11 vira −1).
  const signed = props.steps > 6 ? props.steps - 12 : props.steps;
  return `${signed > 0 ? "+" : "−"}${Math.abs(signed)} semitom${Math.abs(signed) > 1 ? "s" : ""}`;
});
</script>

<style scoped>
.key-stepper {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.key-stepper-label {
  min-width: 64px;
  text-align: center;
  font-size: 0.8125rem;
  font-weight: 800;
  white-space: nowrap;
}

.key-stepper-reset {
  letter-spacing: 0;
}
</style>
