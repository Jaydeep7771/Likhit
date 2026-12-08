/**
 * One retrieval signal as a labelled bar.
 *
 * Colour is bound to the signal, not the value, so the eye learns "cyan =
 * vector" and can read a whole candidate table without the legend.
 */
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { MONO, SIGNAL_COLORS, type SignalKey } from '../../theme';

interface ScoreBarProps {
  signal: SignalKey;
  label: string;
  value: number;
  /** Pre-normalisation number, shown in the tooltip for auditability. */
  rawLabel?: string;
  /** Relative weight in the fused score, when known. */
  weight?: number;
  compact?: boolean;
}

export function ScoreBar({ signal, label, value, rawLabel, weight, compact }: ScoreBarProps) {
  const color = SIGNAL_COLORS[signal];
  const pct = Math.max(0, Math.min(1, value)) * 100;

  return (
    <Tooltip
      title={
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>
            {label}
          </Typography>
          <Typography variant="caption" sx={{ fontFamily: MONO, display: 'block' }}>
            normalised: {value.toFixed(4)}
          </Typography>
          {rawLabel && (
            <Typography variant="caption" sx={{ fontFamily: MONO, display: 'block' }}>
              raw: {rawLabel}
            </Typography>
          )}
          {weight !== undefined && (
            <Typography variant="caption" sx={{ fontFamily: MONO, display: 'block' }}>
              weight: {weight.toFixed(2)} → contributes {(value * weight).toFixed(4)}
            </Typography>
          )}
        </Box>
      }
    >
      <Stack spacing={0.4} sx={{ minWidth: compact ? 64 : 110, cursor: 'help' }}>
        {!compact && (
          <Stack direction="row" justifyContent="space-between" alignItems="baseline">
            <Typography sx={{ fontSize: '0.68rem', color: 'text.secondary', fontWeight: 600 }}>{label}</Typography>
            <Typography sx={{ fontSize: '0.68rem', fontFamily: MONO, color }}>{value.toFixed(2)}</Typography>
          </Stack>
        )}
        <Box
          sx={{
            height: compact ? 5 : 6,
            borderRadius: 999,
            backgroundColor: 'rgba(148,163,184,0.14)',
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              width: `${pct}%`,
              height: '100%',
              borderRadius: 999,
              background: `linear-gradient(90deg, ${color}99, ${color})`,
              transition: 'width 520ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </Box>
        {compact && (
          <Typography sx={{ fontSize: '0.62rem', fontFamily: MONO, color, textAlign: 'right' }}>
            {value.toFixed(2)}
          </Typography>
        )}
      </Stack>
    </Tooltip>
  );
}
