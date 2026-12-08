/** Confidence as a number plus a bar, coloured by the acceptance thresholds. */
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { confidenceColor, MONO } from '../../theme';

const TONE_HEX = { success: '#34D399', warning: '#FBBF24', error: '#F87171' } as const;

export function ConfidenceMeter({ value, threshold }: { value: number; threshold?: number }) {
  const tone = confidenceColor(value);
  const color = TONE_HEX[tone];

  return (
    <Tooltip
      title={
        <Box>
          <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO }}>
            confidence = {value.toFixed(4)}
          </Typography>
          <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
            Dominated by the hybrid retrieval score (65%), blended with the model's stated certainty (35%), then
            penalised for ambiguity and poor legibility.
          </Typography>
          {threshold !== undefined && (
            <Typography variant="caption" sx={{ display: 'block', mt: 0.5, fontFamily: MONO }}>
              accept threshold = {threshold}
            </Typography>
          )}
        </Box>
      }
    >
      <Stack spacing={0.5} sx={{ minWidth: 76, cursor: 'help' }}>
        <Typography sx={{ fontFamily: MONO, fontSize: '0.82rem', fontWeight: 600, color }}>
          {(value * 100).toFixed(0)}%
        </Typography>
        <Box sx={{ height: 5, borderRadius: 999, backgroundColor: 'rgba(148,163,184,0.16)', overflow: 'hidden' }}>
          <Box
            sx={{
              width: `${Math.max(2, value * 100)}%`,
              height: '100%',
              borderRadius: 999,
              background: `linear-gradient(90deg, ${color}88, ${color})`,
              transition: 'width 600ms cubic-bezier(0.22,1,0.36,1)',
            }}
          />
        </Box>
      </Stack>
    </Tooltip>
  );
}
