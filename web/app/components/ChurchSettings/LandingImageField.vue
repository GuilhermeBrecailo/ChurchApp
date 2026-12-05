<template>
  <div class="landing-image-field">
    <p class="landing-image-label">{{ label }}</p>
    <div class="landing-image-row">
      <div class="landing-image-thumb" :class="{ empty: !url }">
        <img v-if="url" :src="url" alt="" />
        <ImageIcon v-else size="22" aria-hidden="true" />
      </div>
      <div class="d-flex flex-wrap ga-2">
        <v-btn
          variant="tonal"
          color="primary"
          class="text-none font-weight-bold"
          min-height="44"
          :loading="uploading"
          :disabled="disabled"
          @click="input?.click()"
        >
          <Upload size="16" class="mr-2" aria-hidden="true" /> {{ url ? "Trocar foto" : "Enviar foto" }}
        </v-btn>
        <v-btn
          v-if="url"
          variant="text"
          class="text-none"
          min-height="44"
          :disabled="disabled || uploading"
          @click="emit('update:url', undefined)"
        >
          Remover
        </v-btn>
      </div>
      <input
        ref="input"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        class="d-none"
        :aria-label="label"
        @change="onFile"
      />
    </div>
    <p v-if="hint" class="landing-image-hint">{{ hint }} PNG, JPG ou WEBP, até 5 MB.</p>
  </div>
</template>

<script setup lang="ts">
/** Foto da landing (capa ou Sobre nós): envia e devolve a URL; quem salva é a página. */
import { ref } from "vue";
import { ImageIcon, Upload } from "lucide-vue-next";

defineProps<{ label: string; url?: string; hint?: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:url": [value: string | undefined] }>();

const { uploadLandingImage } = useChurch();
const toast = useAppToast();
const input = ref<HTMLInputElement | null>(null);
const uploading = ref(false);

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

const onFile = async (event: Event) => {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = "";
  if (!file) return;
  if (!TYPES.includes(file.type)) {
    toast.error("Envie uma imagem PNG, JPG ou WEBP.");
    return;
  }
  if (file.size > MAX_BYTES) {
    toast.error("A imagem deve ter no máximo 5 MB.");
    return;
  }

  uploading.value = true;
  const { data, error } = await uploadLandingImage(file);
  uploading.value = false;
  if (error || !data?.url) {
    toast.error(error || "Não foi possível enviar a foto.");
    return;
  }
  emit("update:url", data.url);
};
</script>

<style scoped>
.landing-image-label {
  color: var(--app-color-text-muted);
  font-size: 0.8125rem;
  font-weight: 700;
  margin: 0 0 8px;
}

.landing-image-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}

.landing-image-thumb {
  border-radius: 10px;
  display: grid;
  flex-shrink: 0;
  height: 64px;
  overflow: hidden;
  place-items: center;
  width: 96px;
}

.landing-image-thumb.empty {
  border: 1px dashed rgba(var(--v-border-color), var(--v-border-opacity));
  color: var(--app-color-text-muted);
}

.landing-image-thumb img {
  height: 100%;
  object-fit: cover;
  width: 100%;
}

.landing-image-hint {
  color: var(--app-color-text-muted);
  font-size: 0.8125rem;
  margin: 8px 0 0;
}
</style>
