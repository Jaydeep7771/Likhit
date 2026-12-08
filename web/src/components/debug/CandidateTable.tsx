/**
 * Top-K candidate table with the full score matrix.
 *
 * Every number the ranking used is here, normalised value and raw value both,
 * because "why did it pick that" has to be answerable without attaching a
 * debugger. The `sources` column shows which retrievers found the product -
 * agreement across independent retrievers is itself evidence.
 */
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { Candidate } from '../../api/types';
import { useHealth } from '../../hooks/useHealth';
import { MONO, SIGNAL_COLORS } from '../../theme';
import { ScoreBar } from '../common/ScoreBar';

const SOURCE_COLORS: Record<string, string> = {
  alias: SIGNAL_COLORS.alias,
  vector: SIGNAL_COLORS.vector,
  lexical: SIGNAL_COLORS.fuzzy,
};

interface CandidateTableProps {
  candidates: Candidate[];
  /** Product id the arbiter settled on, highlighted in the table. */
  chosenProductId: string | null;
}

export function CandidateTable({ candidates, chosenProductId }: CandidateTableProps) {
  const { data: health } = useHealth();
  const weights = health?.retrieval.weights;

  if (candidates.length === 0) {
    return (
      <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic', py: 2 }}>
        No candidates were retrieved for this line.
      </Typography>
    );
  }

  return (
    // minWidth forces horizontal scrolling rather than squeezing ten columns
    // into whatever is left after the control rail.
    <TableContainer sx={{ maxHeight: 540 }}>
      <Table size="small" stickyHeader sx={{ minWidth: 1180 }}>
        <TableHead>
          <TableRow>
            <TableCell width={40}>#</TableCell>
            <TableCell width={210}>Product</TableCell>
            <TableCell width={170}>Matched on</TableCell>
            <TableCell width={112}>Retrieved by</TableCell>
            <TableCell width={108}>
              <Tooltip title="Weighted sum of the five signals; an exact alias match raises the floor to 0.88.">
                <span>Hybrid</span>
              </Tooltip>
            </TableCell>
            <TableCell width={96}>Alias</TableCell>
            <TableCell width={96}>Vector</TableCell>
            <TableCell width={96}>Fuzzy</TableCell>
            <TableCell width={96}>Edit dist.</TableCell>
            <TableCell width={96}>BM25</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {candidates.map((candidate) => {
            const chosen = candidate.product.id === chosenProductId;
            return (
              <TableRow
                key={candidate.product.id}
                hover
                sx={{
                  backgroundColor: chosen ? 'rgba(52,211,153,0.09)' : undefined,
                  borderLeft: '2px solid',
                  borderLeftColor: chosen ? 'success.main' : 'transparent',
                }}
              >
                <TableCell>
                  <Typography sx={{ fontFamily: MONO, fontSize: '0.72rem', color: chosen ? 'success.main' : 'text.disabled' }}>
                    {candidate.rank}
                  </Typography>
                </TableCell>

                <TableCell>
                  <Typography sx={{ fontSize: '0.84rem', fontWeight: chosen ? 650 : 500 }} noWrap>
                    {candidate.product.canonicalName}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: 'text.disabled', fontFamily: MONO, display: 'block' }}
                    noWrap
                  >
                    {candidate.product.id} · {candidate.product.category}
                  </Typography>
                </TableCell>

                <TableCell>
                  {candidate.matchedAlias ? (
                    <Tooltip title={candidate.explain.join(' · ') || 'No explanation recorded'}>
                      <Typography sx={{ fontSize: '0.82rem', cursor: 'help' }} noWrap>
                        {candidate.matchedAlias}
                      </Typography>
                    </Tooltip>
                  ) : (
                    <Typography sx={{ color: 'text.disabled' }}>—</Typography>
                  )}
                  <Typography
                    variant="caption"
                    sx={{ color: 'text.disabled', fontFamily: MONO, display: 'block' }}
                    noWrap
                  >
                    {/* Cap the language list: a 5-tag product would otherwise
                        wrap and double every row's height. */}
                    {candidate.product.languages.slice(0, 3).join(' ')}
                    {candidate.product.languages.length > 3 ? ` +${candidate.product.languages.length - 3}` : ''}
                  </Typography>
                </TableCell>

                <TableCell>
                  <Stack direction="row" spacing={0.4}>
                    {candidate.sources.map((source) => (
                      <Tooltip key={source} title={`Surfaced by the ${source} retriever`}>
                        <Chip
                          size="small"
                          label={source.slice(0, 3)}
                          sx={{
                            height: 18,
                            fontSize: '0.58rem',
                            color: SOURCE_COLORS[source] ?? 'inherit',
                            borderColor: `${SOURCE_COLORS[source] ?? '#888'}66`,
                            backgroundColor: `${SOURCE_COLORS[source] ?? '#888'}14`,
                            border: '1px solid',
                          }}
                        />
                      </Tooltip>
                    ))}
                  </Stack>
                </TableCell>

                <TableCell>
                  <Box sx={{ fontWeight: 700 }}>
                    <ScoreBar signal="hybrid" label="Hybrid" value={candidate.scores.hybrid} />
                  </Box>
                </TableCell>

                <TableCell>
                  <ScoreBar
                    signal="alias"
                    label="Alias"
                    value={candidate.scores.alias}
                    weight={weights?.alias}
                    compact
                  />
                </TableCell>
                <TableCell>
                  <ScoreBar
                    signal="vector"
                    label="Vector (cosine)"
                    value={candidate.scores.vector}
                    rawLabel={`cosine ${candidate.raw.cosineSimilarity.toFixed(4)}`}
                    weight={weights?.vector}
                    compact
                  />
                </TableCell>
                <TableCell>
                  <ScoreBar
                    signal="fuzzy"
                    label="Fuzzy (trigram + Jaro-Winkler)"
                    value={candidate.scores.fuzzy}
                    rawLabel={`trigram ${candidate.raw.trigramSimilarity.toFixed(3)}, jaro-winkler ${candidate.raw.jaroWinkler.toFixed(3)}`}
                    weight={weights?.fuzzy}
                    compact
                  />
                </TableCell>
                <TableCell>
                  <ScoreBar
                    signal="editDistance"
                    label="Edit distance (Levenshtein)"
                    value={candidate.scores.editDistance}
                    rawLabel={
                      candidate.raw.editDistanceRaw >= 0
                        ? `${candidate.raw.editDistanceRaw} character edit(s)`
                        : 'not computed'
                    }
                    weight={weights?.editDistance}
                    compact
                  />
                </TableCell>
                <TableCell>
                  <ScoreBar
                    signal="bm25"
                    label="Okapi BM25"
                    value={candidate.scores.bm25}
                    rawLabel={`raw ${candidate.raw.bm25Raw.toFixed(4)} (saturated: x/(x+6))`}
                    weight={weights?.bm25}
                    compact
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
