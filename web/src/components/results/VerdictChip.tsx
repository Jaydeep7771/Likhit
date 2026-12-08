/**
 * Renders the arbitration verdict.
 *
 * This chip is the auditable record of how the LLM and the retrieval pipeline
 * interacted on each line - including the cases where the LLM was overruled.
 */
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import type { ArbitrationVerdict } from '../../api/types';

type Tone = 'success' | 'info' | 'warning' | 'error' | 'default';

const VERDICTS: Record<ArbitrationVerdict, { label: string; tone: Tone; help: string }> = {
  llm_agreed_with_retrieval: {
    label: 'LLM agreed',
    tone: 'success',
    help: 'Gemini selected the same product the hybrid retriever ranked first. Two independent methods concur.',
  },
  llm_reranked_within_candidates: {
    label: 'LLM reranked',
    tone: 'info',
    help: 'Gemini chose a different candidate from the retrieved set, and the retrieval evidence for that pick was close enough to accept. Typically a language-based tie-break.',
  },
  llm_overridden_hallucination: {
    label: 'Hallucination blocked',
    tone: 'error',
    help: 'Gemini named a product that was not in the candidate set. The answer was rejected and the retrieval winner used instead.',
  },
  llm_overridden_low_support: {
    label: 'LLM overridden',
    tone: 'warning',
    help: 'Gemini picked a candidate whose retrieval score was far below the winner. Insufficient evidence, so the retrieval result stands.',
  },
  retrieval_only: {
    label: 'Retrieval only',
    tone: 'default',
    help: 'No usable LLM decision for this line (abstained, omitted, or offline mode). The answer comes purely from the hybrid retrieval score.',
  },
  no_match: {
    label: 'No candidates',
    tone: 'error',
    help: 'Retrieval surfaced nothing for this line. Needs a new alias or a catalog entry.',
  },
};

export function VerdictChip({ verdict }: { verdict: ArbitrationVerdict }) {
  const config = VERDICTS[verdict] ?? { label: verdict, tone: 'default' as Tone, help: '' };

  return (
    <Tooltip title={config.help}>
      <Chip
        size="small"
        label={config.label}
        variant="outlined"
        color={config.tone === 'default' ? undefined : config.tone}
        sx={{ cursor: 'help' }}
      />
    </Tooltip>
  );
}
