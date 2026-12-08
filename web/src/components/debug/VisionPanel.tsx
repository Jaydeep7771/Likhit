/** Raw vision stage output: languages, notes, every extracted line, raw JSON. */
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { VisionExtraction } from '../../api/types';
import { MONO } from '../../theme';
import { JsonBlock } from '../common/JsonBlock';
import { StatTile } from '../common/StatTile';

export function VisionPanel({ vision }: { vision: VisionExtraction | null }) {
  if (!vision) {
    return (
      <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic' }}>
        No vision output yet.
      </Typography>
    );
  }

  return (
    <Stack spacing={2}>
      {vision.usedFallback && (
        <Alert severity="warning" variant="outlined">
          This transcription came from the <strong>offline mock provider</strong>, not from the uploaded image. Set
          <Box component="code" sx={{ fontFamily: MONO, mx: 0.5 }}>
            GEMINI_API_KEY
          </Box>
          to read real handwriting.
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1 }}>
        <StatTile label="Model" value={vision.model} />
        <StatTile label="Lines extracted" value={vision.lines.length} tone="info" />
        <StatTile
          label="Overall confidence"
          value={vision.overallConfidence.toFixed(3)}
          tone={vision.overallConfidence >= 0.85 ? 'success' : 'warning'}
        />
        <StatTile label="Latency" value={`${vision.latencyMs}ms`} tone="success" />
      </Box>

      <Box>
        <Typography variant="overline">Detected languages</Typography>
        <Stack direction="row" spacing={0.75} sx={{ mt: 0.75 }} flexWrap="wrap" useFlexGap>
          {vision.detectedLanguages.length > 0 ? (
            vision.detectedLanguages.map((language) => (
              <Chip key={language} size="small" color="secondary" variant="outlined" label={language} />
            ))
          ) : (
            <Typography variant="caption" color="text.disabled">
              none reported
            </Typography>
          )}
        </Stack>
      </Box>

      {vision.notes.length > 0 && (
        <Box>
          <Typography variant="overline">Image-quality notes</Typography>
          <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5, '& li': { fontSize: '0.8rem', color: '#94A3B8', lineHeight: 1.7 } }}>
            {vision.notes.map((note, index) => (
              <li key={index}>{note}</li>
            ))}
          </Box>
        </Box>
      )}

      <Box>
        <Typography variant="overline">Extracted lines</Typography>
        <Table size="small" sx={{ mt: 0.75 }}>
          <TableHead>
            <TableRow>
              <TableCell width={44}>#</TableCell>
              <TableCell>Verbatim text</TableCell>
              <TableCell width={110}>Language</TableCell>
              <TableCell width={100}>Confidence</TableCell>
              <TableCell>Ambiguities</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {vision.lines.map((line) => (
              <TableRow key={line.index} hover>
                <TableCell>
                  <Typography sx={{ fontFamily: MONO, fontSize: '0.72rem', color: 'text.disabled' }}>
                    {line.index + 1}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography sx={{ fontSize: '0.95rem' }}>{line.text}</Typography>
                </TableCell>
                <TableCell>{line.language}</TableCell>
                <TableCell>
                  <Typography
                    sx={{
                      fontFamily: MONO,
                      fontSize: '0.78rem',
                      color: line.confidence >= 0.85 ? 'success.main' : line.confidence >= 0.7 ? 'warning.main' : 'error.main',
                    }}
                  >
                    {line.confidence.toFixed(2)}
                  </Typography>
                </TableCell>
                <TableCell>
                  {line.ambiguities.length === 0 ? (
                    <Typography variant="caption" color="text.disabled">
                      —
                    </Typography>
                  ) : (
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                      {line.ambiguities.map((ambiguity) => (
                        <Chip key={ambiguity} size="small" variant="outlined" color="warning" label={ambiguity} />
                      ))}
                    </Stack>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>

      <Box>
        <Typography variant="overline">Gemini raw response</Typography>
        <Box sx={{ mt: 0.75 }}>
          <JsonBlock value={vision.rawResponse} asText maxHeight={420} />
        </Box>
      </Box>
    </Stack>
  );
}
