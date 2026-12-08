/**
 * A short, permanent statement of the system's central design decision.
 *
 * It is in the UI rather than only in the README because the single most
 * common misreading of a demo like this is "it's an OCR wrapper". Anyone
 * looking at the screen should be able to see why it is not.
 */
import SchemaRoundedIcon from '@mui/icons-material/SchemaRounded';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { MONO, SIGNAL_COLORS, SURFACE } from '../../theme';
import { SectionCard } from '../common/SectionCard';

const SIGNALS = [
  { key: 'alias' as const, label: 'Alias matching', note: 'multilingual dictionary, exact → token' },
  { key: 'vector' as const, label: 'Vector similarity', note: 'pgvector HNSW, cosine' },
  { key: 'fuzzy' as const, label: 'Fuzzy matching', note: 'trigram Dice + Jaro-Winkler' },
  { key: 'editDistance' as const, label: 'Edit distance', note: 'length-normalised Levenshtein' },
  { key: 'bm25' as const, label: 'Okapi BM25', note: 'IDF-weighted lexical ranking' },
];

export function ArchitectureNote() {
  return (
    <SectionCard title="How this decides" subtitle="Gemini reads; retrieval decides" icon={<SchemaRoundedIcon />}>
      <Stack spacing={1.75}>
        <Typography variant="body2" color="text.secondary">
          Gemini is never asked what the products are. It transcribes pixels, then later picks from a closed list of
          candidates the retriever has already justified. A choice outside that list is rejected automatically.
        </Typography>

        <Box>
          <Typography variant="overline">Five retrieval signals, fused</Typography>
          <Stack spacing={0.85} sx={{ mt: 0.85 }}>
            {SIGNALS.map((signal) => (
              <Stack key={signal.key} direction="row" spacing={1.25} alignItems="center">
                <Box
                  sx={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    flexShrink: 0,
                    backgroundColor: SIGNAL_COLORS[signal.key],
                    boxShadow: `0 0 8px ${SIGNAL_COLORS[signal.key]}88`,
                  }}
                />
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: '0.8rem', fontWeight: 600 }}>{signal.label}</Typography>
                  <Typography variant="caption" sx={{ color: 'text.disabled', fontFamily: MONO, fontSize: '0.66rem' }}>
                    {signal.note}
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
        </Box>

        <Box
          sx={{
            p: 1.25,
            borderRadius: 2,
            backgroundColor: SURFACE.canvas,
            border: `1px solid ${SURFACE.hairline}`,
          }}
        >
          <Typography variant="caption" sx={{ color: 'text.secondary', lineHeight: 1.75, display: 'block' }}>
            The same pipeline works for pharmacy SKUs, warehouse part numbers, prescriptions and invoice lines. Only the
            catalog and its alias dictionary change.
          </Typography>
        </Box>
      </Stack>
    </SectionCard>
  );
}
