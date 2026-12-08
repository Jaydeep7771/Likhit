/**
 * The pipeline orchestrator.
 *
 *   upload -> vision -> normalization -> hybrid retrieval -> reasoning -> finalize
 *
 * This class is the only place that knows the stage order. Every dependency
 * arrives through the constructor as an interface, so the whole pipeline can be
 * re-pointed at a different OCR engine, vector store or reasoner by changing
 * one factory function.
 *
 * Progress is reported through an optional `onEvent` callback rather than being
 * written to a response, which is what lets the same code path serve both the
 * plain JSON endpoint and the SSE streaming endpoint.
 */
import { randomUUID } from 'node:crypto';
import { appConfig } from '../config/index.js';
import { AppError } from '../core/errors.js';
import { createLogger } from '../core/logger.js';
import { mapWithConcurrency } from '../utils/async.js';
import { LineNormalizer } from '../modules/alias/index.js';
import { REASONING_PROMPT_VERSION, VISION_PROMPT_VERSION } from '../modules/prompts/index.js';
import { DecisionArbiter, type HybridRetriever } from '../modules/retrieval/index.js';
import type { EmbeddingService } from '../modules/embeddings/index.js';
import type { ImagePayload, IProductSelector, IVisionExtractor } from '../modules/gemini/index.js';
import type { IProductRepository } from '../modules/database/index.js';
import type {
  Candidate,
  DebugTrace,
  NormalizedLine,
  PipelineEvent,
  PipelineStageId,
  RecognitionResult,
  RecognizedItem,
  ReasoningOutput,
  RetrievalResult,
  StageReport,
  VisionExtraction,
} from '../types/domain.js';
import type { CatalogService } from './CatalogService.js';

const log = createLogger('pipeline');

export type PipelineEventHandler = (event: PipelineEvent) => void;

const STAGE_LABELS: Record<PipelineStageId, string> = {
  upload: 'Upload received',
  vision: 'Gemini Vision - transcription',
  normalization: 'Normalization - multilingual aliases',
  retrieval: 'Hybrid retrieval - 5 signals',
  reasoning: 'Gemini reasoning - constrained selection',
  finalize: 'Arbitration - final output',
};

/**
 * Lines are retrieved for in parallel but bounded: each line issues one
 * embedding call and one vector query, and an unbounded fan-out on a 40-item
 * list would rate-limit us.
 */
const RETRIEVAL_CONCURRENCY = 4;

export class PipelineService {
  private readonly normalizer = new LineNormalizer();
  private readonly arbiter = new DecisionArbiter();

  constructor(
    private readonly vision: IVisionExtractor,
    private readonly catalog: CatalogService,
    private readonly retriever: HybridRetriever,
    private readonly selector: IProductSelector,
    private readonly embeddings: EmbeddingService,
    private readonly repository: IProductRepository,
  ) {}

  async run(image: ImagePayload, onEvent?: PipelineEventHandler): Promise<RecognitionResult> {
    const requestId = randomUUID();
    const startedAt = Date.now();
    const stages: StageReport[] = [];

    /** Opens a stage, emits it, and returns a closer that records the outcome. */
    const beginStage = (id: PipelineStageId) => {
      const report: StageReport = {
        id,
        label: STAGE_LABELS[id],
        status: 'running',
        startedAt: Date.now(),
        finishedAt: null,
        latencyMs: null,
        detail: '',
        error: null,
      };
      stages.push(report);
      onEvent?.({ type: 'stage', stage: { ...report } });

      return {
        done: (detail: string) => {
          report.status = 'done';
          report.finishedAt = Date.now();
          report.latencyMs = report.finishedAt - report.startedAt;
          report.detail = detail;
          onEvent?.({ type: 'stage', stage: { ...report } });
        },
        fail: (error: unknown) => {
          report.status = 'error';
          report.finishedAt = Date.now();
          report.latencyMs = report.finishedAt - report.startedAt;
          report.error = error instanceof Error ? error.message : String(error);
          report.detail = 'Stage failed';
          onEvent?.({ type: 'stage', stage: { ...report } });
        },
      };
    };

    log.info('pipeline started', { requestId, filename: image.filename, bytes: image.buffer.byteLength });

    // --- Stage 0: upload ----------------------------------------------------
    const uploadStage = beginStage('upload');
    uploadStage.done(`${image.filename} (${formatBytes(image.buffer.byteLength)}, ${image.mimeType})`);

    // --- Stage 1: vision ----------------------------------------------------
    const visionStage = beginStage('vision');
    let extraction: VisionExtraction;
    try {
      extraction = await this.vision.extract(image);
      visionStage.done(
        `${extraction.lines.length} line(s), languages: ${extraction.detectedLanguages.join(', ') || 'unknown'}` +
          (extraction.usedFallback ? ' [offline mock]' : ''),
      );
      onEvent?.({ type: 'vision', extraction });
    } catch (error) {
      visionStage.fail(error);
      throw AppError.from(error, 'VISION_FAILED');
    }

    // --- Stage 2: normalization --------------------------------------------
    const normalizeStage = beginStage('normalization');
    let normalizedLines: NormalizedLine[];
    try {
      // The alias index is injected as a resolver so the normalizer stays
      // decoupled from the catalog.
      normalizedLines = extraction.lines.map((line) =>
        this.normalizer.normalize(line, (partial) => this.catalog.aliasIndex.match(partial)),
      );
      const withAlias = normalizedLines.filter((line) => line.aliasHits.length > 0).length;
      normalizeStage.done(`${normalizedLines.length} line(s) normalised, ${withAlias} with a direct alias hit`);
      onEvent?.({ type: 'normalized', lines: normalizedLines });
    } catch (error) {
      normalizeStage.fail(error);
      throw AppError.from(error, 'INTERNAL');
    }

    // --- Stage 3: hybrid retrieval -----------------------------------------
    const retrievalStage = beginStage('retrieval');
    const retrievalByLine: Record<number, RetrievalResult> = {};
    let retrievalInputs: { line: NormalizedLine; candidates: Candidate[] }[] = [];
    try {
      const results = await mapWithConcurrency(normalizedLines, RETRIEVAL_CONCURRENCY, async (line) => {
        const result = await this.retriever.retrieve(line);
        retrievalByLine[line.index] = result;
        onEvent?.({ type: 'retrieval', lineIndex: line.index, result });
        return { line, candidates: result.candidates };
      });

      retrievalInputs = results;
      const totalCandidates = results.reduce((sum, r) => sum + r.candidates.length, 0);
      retrievalStage.done(
        `${totalCandidates} candidate(s) across ${results.length} line(s), top-${appConfig.retrieval.topK} each`,
      );
    } catch (error) {
      retrievalStage.fail(error);
      throw AppError.from(error, 'RETRIEVAL_FAILED');
    }

    // --- Stage 4: reasoning -------------------------------------------------
    const reasoningStage = beginStage('reasoning');
    let reasoning: ReasoningOutput;
    try {
      reasoning = await this.selector.select(retrievalInputs);
      reasoningStage.done(
        `${reasoning.decisions.length} decision(s) in ${reasoning.latencyMs}ms` +
          (reasoning.usedFallback ? ' [retrieval-only, offline]' : ''),
      );
    } catch (error) {
      // A reasoning failure is recoverable: retrieval alone can still answer.
      reasoningStage.fail(error);
      log.error('reasoning failed; falling back to retrieval-only output', { error: (error as Error).message });
      reasoning = {
        decisions: [],
        rawResponse: `Reasoning failed: ${(error as Error).message}`,
        model: 'n/a',
        latencyMs: 0,
        usedFallback: true,
      };
    }

    // --- Stage 5: arbitration ----------------------------------------------
    const finalizeStage = beginStage('finalize');
    const items: RecognizedItem[] = [];
    const arbitrationTrace: DebugTrace['arbitration'] = [];

    try {
      const decisionsByLine = new Map(reasoning.decisions.map((decision) => [decision.lineIndex, decision]));

      for (const { line, candidates } of retrievalInputs) {
        const outcome = this.arbiter.arbitrate({
          line,
          candidates,
          decision: decisionsByLine.get(line.index),
          lineConfidence: extraction.lines[line.index]?.confidence ?? 0.5,
          visionUsedFallback: extraction.usedFallback,
          reasoningUsedFallback: reasoning.usedFallback,
        });

        items.push(outcome.item);
        arbitrationTrace.push(outcome.trace);
        onEvent?.({ type: 'item', item: outcome.item });
      }

      const resolved = items.filter((item) => item.status === 'resolved').length;
      const overridden = arbitrationTrace.filter((t) => t.verdict.startsWith('llm_overridden')).length;
      finalizeStage.done(
        `${resolved}/${items.length} resolved` + (overridden > 0 ? `, ${overridden} LLM pick(s) overridden` : ''),
      );
    } catch (error) {
      finalizeStage.fail(error);
      throw AppError.from(error, 'INTERNAL');
    }

    const result: RecognitionResult = {
      requestId,
      createdAt: new Date().toISOString(),
      imageMeta: {
        filename: image.filename,
        mimeType: image.mimeType,
        bytes: image.buffer.byteLength,
      },
      items,
      stages,
      totalLatencyMs: Date.now() - startedAt,
      debug: {
        vision: extraction,
        normalizedLines,
        retrieval: retrievalByLine,
        reasoning,
        arbitration: arbitrationTrace,
        providers: {
          vision: `${this.vision.name} (${VISION_PROMPT_VERSION})`,
          reasoning: `${this.selector.name} (${REASONING_PROMPT_VERSION})`,
          embeddings: this.embeddings.name,
          repository: this.repository.name,
          vectorIndex: this.repository.vectorIndex,
        },
        weights: { ...appConfig.retrieval.weights },
      },
    };

    log.info('pipeline finished', {
      requestId,
      lines: items.length,
      resolved: items.filter((i) => i.status === 'resolved').length,
      ms: result.totalLatencyMs,
    });

    onEvent?.({ type: 'done', result });
    return result;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
