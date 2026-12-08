/** Which implementation answered each interface, and the active score weights. */
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { DebugTrace } from '../../api/types';
import { useHealth } from '../../hooks/useHealth';
import { MONO, SURFACE, type SignalKey } from '../../theme';
import { ScoreBar } from '../common/ScoreBar';
import { JsonBlock } from '../common/JsonBlock';

const SIGNAL_LABELS: Record<SignalKey, string> = {
  alias: 'Alias matching',
  vector: 'Vector similarity',
  fuzzy: 'Fuzzy (trigram + Jaro-Winkler)',
  editDistance: 'Edit distance (Levenshtein)',
  bm25: 'Okapi BM25',
  hybrid: 'Fused hybrid',
};

export function ProvidersPanel({ trace }: { trace: DebugTrace | null }) {
  const { data: health } = useHealth();
  const weights = trace?.weights ?? health?.retrieval.weights;

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="overline">Active implementations</Typography>
        <Box sx={{ mt: 0.75 }}>
          {trace ? (
            <Stack spacing={0.75}>
              {Object.entries(trace.providers).map(([key, value]) => (
                <Stack
                  key={key}
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={{ xs: 0, sm: 1.5 }}
                  sx={{
                    px: 1.5,
                    py: 1,
                    borderRadius: 2,
                    backgroundColor: SURFACE.canvas,
                    border: `1px solid ${SURFACE.hairline}`,
                  }}
                >
                  <Typography sx={{ minWidth: 112, fontSize: '0.78rem', fontWeight: 650, color: 'text.secondary' }}>
                    {key}
                  </Typography>
                  <Typography sx={{ fontFamily: MONO, fontSize: '0.76rem', wordBreak: 'break-all' }}>{value}</Typography>
                </Stack>
              ))}
            </Stack>
          ) : (
            <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic' }}>
              Run the pipeline to see which providers answered.
            </Typography>
          )}
        </Box>
      </Box>

      <Box>
        <Typography variant="overline">Hybrid score weights (normalised to sum to 1)</Typography>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' },
            gap: 2,
            mt: 1,
          }}
        >
          {weights &&
            (Object.keys(SIGNAL_LABELS) as SignalKey[])
              .filter((key) => key !== 'hybrid' && weights[key] !== undefined)
              .map((key) => (
                <ScoreBar key={key} signal={key} label={SIGNAL_LABELS[key]} value={weights[key] as number} />
              ))}
        </Box>
        <Typography variant="caption" sx={{ display: 'block', mt: 1.25, color: 'text.disabled', lineHeight: 1.7 }}>
          Set these with <Box component="code" sx={{ fontFamily: MONO }}>WEIGHT_ALIAS</Box>,{' '}
          <Box component="code" sx={{ fontFamily: MONO }}>WEIGHT_VECTOR</Box>,{' '}
          <Box component="code" sx={{ fontFamily: MONO }}>WEIGHT_FUZZY</Box>,{' '}
          <Box component="code" sx={{ fontFamily: MONO }}>WEIGHT_EDIT_DISTANCE</Box> and{' '}
          <Box component="code" sx={{ fontFamily: MONO }}>WEIGHT_BM25</Box>. They are renormalised at boot, so they do
          not have to add up to 1 yourself.
        </Typography>
      </Box>

      {health && (
        <Box>
          <Typography variant="overline">Backend capability report (/api/health)</Typography>
          <Box sx={{ mt: 0.75 }}>
            <JsonBlock value={health} maxHeight={320} />
          </Box>
        </Box>
      )}
    </Stack>
  );
}
