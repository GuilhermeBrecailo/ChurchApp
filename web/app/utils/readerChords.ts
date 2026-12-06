import {
  normalizeSongKey,
  transposeChordText,
  transposeSongKey,
} from "../../composables/useSongChords";

export type ReaderChordsSong = {
  metadata?: {
    key?: string;
    chords?: string;
    keyboardChords?: string;
  } | null;
};

/** Deslocamento do músico em semitons, sempre 0..11. Lixo vira 0. */
export const normalizeTransposeSteps = (value: unknown) => {
  if (typeof value !== "number" || !Number.isInteger(value)) return 0;
  return ((value % 12) + 12) % 12;
};

/**
 * Regra única dos leitores (música avulsa e repertório da escala): escolhe a
 * cifra que o músico vê e aplica o deslocamento dele. A base de transposição é
 * o tom em que aquela cifra está escrita.
 */
export const resolveReaderChords = (input: {
  song: ReaderChordsSong;
  steps: number;
  keyboard?: boolean;
  personalChords?: string | null;
  personalKey?: string | null;
}) => {
  const metadata = input.song.metadata ?? {};
  const officialKey = normalizeSongKey(metadata.key || "");

  let source = metadata.chords || "";
  let baseKey = officialKey;

  if (input.keyboard && metadata.keyboardChords) {
    source = metadata.keyboardChords;
  } else if (input.personalChords?.trim()) {
    source = input.personalChords;
    baseKey = normalizeSongKey(input.personalKey || "") || officialKey;
  }

  const steps = normalizeTransposeSteps(input.steps);

  return {
    text: transposeChordText(source, steps),
    key: baseKey ? transposeSongKey(baseKey, steps) : "",
    originalKey: baseKey,
  };
};
