/**
 * Reasoning stage output plus the arbitration ledger.
 *
 * The ledger is the important half: it shows, per line, what the model
 * proposed and what the system actually did with that proposal.
 */
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { DebugTrace, ReasoningOutput } from '../../api/types';
import { MONO } from '../../theme';
import { VerdictChip } from '../results/VerdictChip';
import { JsonBlock } from '../common/JsonBlock';
import { StatTile } from '../common/StatTile';

interface ReasoningPanelProps {
  reasoning: ReasoningOutput | null;
  arbitration: DebugTrace['arbitration'] | null;
}

export function ReasoningPanel({ reasoning, arbitration }: ReasoningPanelProps) {
  if (!reasoning) {
    return (
      <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic' }}>
        No reasoning output yet.
      </Typography>
    );
  }

  const overrides = (arbitration ?? []).filter((entry) => entry.verdict.startsWith('llm_overridden'));

  return (
    <Stack spacing={2}>
      {reasoning.usedFallback && (
        <Alert severity="info" variant="outlined">
          Reasoning ran in <strong>retrieval-only mode</strong>. No LLM opinion was synthesised — each line's answer and
          confidence are the hybrid retrieval score directly.
        </Alert>
      )}

      {overrides.length > 0 && (
        <Alert severity="warning" variant="outlined">
          {overrides.length} model selection{overrides.length === 1 ? '' : 's'} {overrides.length === 1 ? 'was' : 'were'}{' '}
          rejected and replaced by the retrieval winner.
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1 }}>
        <StatTile label="Model" value={reasoning.model} />
        <StatTile label="Decisions" value={reasoning.decisions.length} tone="info" />
        <StatTile label="Overridden" value={overrides.length} tone={overrides.length > 0 ? 'warning' : 'success'} />
        <StatTile label="Latency" value={`${reasoning.latencyMs}ms`} tone="success" />
      </Box>

      <Box>
        <Typography variant="overline">Arbitration ledger</Typography>
        <Table size="small" sx={{ mt: 0.75 }}>
          <TableHead>
            <TableRow>
              <TableCell width={44}>Line</TableCell>
              <TableCell width={170}>Verdict</TableCell>
              <TableCell width={150}>Retrieval #1</TableCell>
              <TableCell width={150}>Model proposed</TableCell>
              <TableCell>Note</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(arbitration ?? []).map((entry) => (
              <TableRow key={entry.lineIndex} hover>
                <TableCell>
                  <Typography sx={{ fontFamily: MONO, fontSize: '0.72rem', color: 'text.disabled' }}>
                    {entry.lineIndex + 1}
                  </Typography>
                </TableCell>
                <TableCell>
                  <VerdictChip verdict={entry.verdict} />
                </TableCell>
                <TableCell>
                  <Typography sx={{ fontFamily: MONO, fontSize: '0.74rem' }}>{entry.topHybridProductId ?? '—'}</Typography>
                </TableCell>
                <TableCell>
                  <Typography
                    sx={{
                      fontFamily: MONO,
                      fontSize: '0.74rem',
                      color: entry.verdict === 'llm_overridden_hallucination' ? 'error.main' : 'text.primary',
                    }}
                  >
                    {entry.llmProductId ?? '—'}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="caption" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                    {entry.note}
                  </Typography>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>

      <Box>
        <Typography variant="overline">Gemini final reasoning (raw response)</Typography>
        <Box sx={{ mt: 0.75 }}>
          <JsonBlock value={reasoning.rawResponse} asText maxHeight={420} />
        </Box>
      </Box>

      <Box>
        <Typography variant="overline">Parsed &amp; validated decisions</Typography>
        <Box sx={{ mt: 0.75 }}>
          <JsonBlock value={reasoning.decisions} maxHeight={360} />
        </Box>
      </Box>
    </Stack>
  );
}
