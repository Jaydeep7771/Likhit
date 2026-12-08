/** Run-level metrics: the first thing to read after a run finishes. */
import HourglassBottomRoundedIcon from '@mui/icons-material/HourglassBottomRounded';
import PlaylistAddCheckRoundedIcon from '@mui/icons-material/PlaylistAddCheckRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import SpeedRoundedIcon from '@mui/icons-material/SpeedRounded';
import Box from '@mui/material/Box';
import { usePipelineStore } from '../../store/pipelineStore';
import { StatTile } from '../common/StatTile';

export function SummaryStrip() {
  const items = usePipelineStore((state) => state.items);
  const result = usePipelineStore((state) => state.result);

  if (items.length === 0) return null;

  const resolved = items.filter((item) => item.status === 'resolved').length;
  const review = items.length - resolved;
  const overrides = (result?.debug.arbitration ?? []).filter((entry) => entry.verdict.startsWith('llm_overridden'));
  const averageConfidence = items.reduce((sum, item) => sum + item.confidence, 0) / items.length;

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' },
        gap: 1.25,
      }}
    >
      <StatTile
        label="Lines resolved"
        value={`${resolved}/${items.length}`}
        tone={resolved === items.length ? 'success' : 'warning'}
        icon={<PlaylistAddCheckRoundedIcon />}
      />
      <StatTile
        label="Needs review"
        value={review}
        tone={review === 0 ? 'success' : 'warning'}
        icon={<ReportProblemRoundedIcon />}
        hint="Lines that were ambiguous or fell below the acceptance threshold"
      />
      <StatTile
        label="Mean confidence"
        value={`${(averageConfidence * 100).toFixed(0)}%`}
        tone={averageConfidence >= 0.75 ? 'success' : 'warning'}
        icon={<SpeedRoundedIcon />}
      />
      <StatTile
        label="LLM overridden"
        value={overrides.length}
        tone={overrides.length > 0 ? 'warning' : 'success'}
        icon={<ShieldRoundedIcon />}
        hint="Model picks rejected because they were hallucinated or unsupported by retrieval"
      />
      <StatTile
        label="Total latency"
        value={result ? `${result.totalLatencyMs}ms` : '—'}
        tone="info"
        icon={<HourglassBottomRoundedIcon />}
      />
    </Box>
  );
}
