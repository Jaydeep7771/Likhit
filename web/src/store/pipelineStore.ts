/**
 * Zustand store for one recognition run.
 *
 * Why Zustand alongside React Query: React Query owns *server state* that is
 * fetched and cached (health, catalog). This store owns *streaming session
 * state* - a progressive, append-only view assembled from SSE frames, which
 * does not fit a request/response cache at all.
 */
import { create } from 'zustand';
import type {
  NormalizedLine,
  PipelineEvent,
  PipelineStageId,
  RecognitionResult,
  RecognizedItem,
  RetrievalResult,
  StageReport,
  VisionExtraction,
} from '../api/types';

export type RunStatus = 'idle' | 'uploading' | 'running' | 'done' | 'error';

/** The canonical stage order, used to render the tracker before any frame arrives. */
export const STAGE_ORDER: { id: PipelineStageId; label: string; blurb: string }[] = [
  { id: 'upload', label: 'Upload', blurb: 'Image received and validated' },
  { id: 'vision', label: 'Gemini Vision', blurb: 'Transcription only — no product identification' },
  { id: 'normalization', label: 'Normalization', blurb: 'Transliteration, quantity parsing, alias lookup' },
  { id: 'retrieval', label: 'Hybrid Retrieval', blurb: 'Alias · Vector · Fuzzy · Edit distance · BM25' },
  { id: 'reasoning', label: 'Gemini Reasoning', blurb: 'Constrained selection from retrieved candidates' },
  { id: 'finalize', label: 'Arbitration', blurb: 'Validate, override, calibrate confidence' },
];

interface PipelineState {
  file: File | null;
  previewUrl: string | null;
  status: RunStatus;
  error: string | null;

  stages: Partial<Record<PipelineStageId, StageReport>>;
  vision: VisionExtraction | null;
  normalizedLines: NormalizedLine[];
  retrieval: Record<number, RetrievalResult>;
  items: RecognizedItem[];
  result: RecognitionResult | null;

  /** Index of the line currently selected in the debug panel. */
  selectedLine: number | null;

  setFile: (file: File | null) => void;
  startRun: () => void;
  applyEvent: (event: PipelineEvent) => void;
  failRun: (message: string) => void;
  selectLine: (index: number | null) => void;
  reset: () => void;
}

const emptyRun = {
  status: 'idle' as RunStatus,
  error: null,
  stages: {},
  vision: null,
  normalizedLines: [] as NormalizedLine[],
  retrieval: {} as Record<number, RetrievalResult>,
  items: [] as RecognizedItem[],
  result: null,
  selectedLine: null,
};

export const usePipelineStore = create<PipelineState>((set, get) => ({
  file: null,
  previewUrl: null,
  ...emptyRun,

  setFile: (file) => {
    // Object URLs are a real leak if not revoked; do it on every replacement.
    const previous = get().previewUrl;
    if (previous) URL.revokeObjectURL(previous);

    set({
      file,
      previewUrl: file ? URL.createObjectURL(file) : null,
      ...emptyRun,
    });
  },

  startRun: () => set({ ...emptyRun, status: 'running' }),

  applyEvent: (event) => {
    switch (event.type) {
      case 'stage':
        set((state) => ({ stages: { ...state.stages, [event.stage.id]: event.stage } }));
        break;
      case 'vision':
        set({ vision: event.extraction });
        break;
      case 'normalized':
        set({ normalizedLines: event.lines });
        break;
      case 'retrieval':
        set((state) => ({ retrieval: { ...state.retrieval, [event.lineIndex]: event.result } }));
        break;
      case 'item':
        // Append in arrival order, replacing any earlier value for that line.
        set((state) => {
          const items = state.items.filter((item) => item.lineIndex !== event.item.lineIndex);
          items.push(event.item);
          items.sort((a, b) => a.lineIndex - b.lineIndex);
          return { items };
        });
        break;
      case 'done':
        set({
          status: 'done',
          result: event.result,
          items: event.result.items,
          vision: event.result.debug.vision,
          normalizedLines: event.result.debug.normalizedLines,
          retrieval: event.result.debug.retrieval,
          selectedLine: event.result.items[0]?.lineIndex ?? null,
        });
        break;
      case 'error':
        set({ status: 'error', error: `${event.code}: ${event.message}` });
        break;
    }
  },

  failRun: (message) => set({ status: 'error', error: message }),
  selectLine: (index) => set({ selectedLine: index }),

  reset: () => {
    const previous = get().previewUrl;
    if (previous) URL.revokeObjectURL(previous);
    set({ file: null, previewUrl: null, ...emptyRun });
  },
}));
