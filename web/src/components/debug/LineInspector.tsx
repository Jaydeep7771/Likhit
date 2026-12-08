/**
 * Per-line forensic view: OCR -> normalization -> alias hits -> retrieval
 * stats -> final arbitration, in the order the pipeline produced them.
 */
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { ExtractedLine, NormalizedLine, RecognizedItem, RetrievalResult } from '../../api/types';
import { MONO, SURFACE } from '../../theme';
import { StatTile } from '../common/StatTile';
import { CandidateTable } from './CandidateTable';

interface LineInspectorProps {
  extracted: ExtractedLine | undefined;
  normalized: NormalizedLine | undefined;
  retrieval: RetrievalResult | undefined;
  item: RecognizedItem | undefined;
  arbitrationNote: string | undefined;
}

export function LineInspector({ extracted, normalized, retrieval, item, arbitrationNote }: LineInspectorProps) {
  if (!normalized) {
    return (
      <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic' }}>
        Select a line to inspect it.
      </Typography>
    );
  }

  return (
    <Stack spacing={2.5}>
      {/* --- OCR --------------------------------------------------------- */}
      <Box>
        <Typography variant="overline">1 · Gemini Vision output (transcription only)</Typography>
        <Box
          sx={{
            mt: 0.75,
            p: 1.5,
            borderRadius: 2,
            backgroundColor: SURFACE.canvas,
            border: `1px solid ${SURFACE.hairline}`,
          }}
        >
          <Typography sx={{ fontSize: '1.1rem', mb: 0.5 }}>{normalized.original}</Typography>
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
            <Chip size="small" variant="outlined" label={`language: ${normalized.language}`} />
            {extracted && (
              <Chip
                size="small"
                variant="outlined"
                color={extracted.confidence >= 0.85 ? 'success' : 'warning'}
                label={`legibility: ${(extracted.confidence * 100).toFixed(0)}%`}
              />
            )}
            {extracted?.ambiguities.map((ambiguity) => (
              <Chip key={ambiguity} size="small" variant="outlined" color="warning" label={`ambiguous: ${ambiguity}`} />
            ))}
          </Stack>
        </Box>
      </Box>

      {/* --- Normalization ---------------------------------------------- */}
      <Box>
        <Typography variant="overline">2 · Normalization</Typography>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
            gap: 1,
            mt: 0.75,
          }}
        >
          <StatTile label="Product text" value={normalized.productText || '—'} />
          <StatTile label="Transliterated" value={normalized.transliterated || '—'} tone="info" />
          <StatTile label="Search key" value={normalized.normalized || '—'} tone="info" />
          <StatTile
            label="Quantity"
            value={
              normalized.quantity.quantity !== null
                ? `${normalized.quantity.quantity} ${normalized.quantity.unit ?? '(unit?)'}`
                : '—'
            }
            hint={
              normalized.quantity.rawToken
                ? `Parsed from the token "${normalized.quantity.rawToken}"`
                : 'No quantity expression found on this line'
            }
            tone={normalized.quantity.quantity !== null ? 'success' : 'default'}
          />
        </Box>

        <Stack direction="row" spacing={0.5} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
          <Typography variant="caption" sx={{ color: 'text.disabled', mr: 0.5 }}>
            tokens:
          </Typography>
          {normalized.tokens.length > 0 ? (
            normalized.tokens.map((token, index) => (
              <Chip key={`${token}-${index}`} size="small" label={token} sx={{ height: 19, fontFamily: MONO, fontSize: '0.64rem' }} />
            ))
          ) : (
            <Typography variant="caption" color="text.disabled">
              none
            </Typography>
          )}
        </Stack>

        <Box
          component="ul"
          sx={{ m: 0, mt: 1.25, pl: 2.5, '& li': { fontSize: '0.74rem', fontFamily: MONO, color: '#94A3B8', lineHeight: 1.75 } }}
        >
          {normalized.appliedRules.map((rule, index) => (
            <li key={`${rule}-${index}`}>{rule}</li>
          ))}
        </Box>
      </Box>

      {/* --- Alias dictionary ------------------------------------------- */}
      <Box>
        <Typography variant="overline">3 · Alias dictionary hits ({normalized.aliasHits.length})</Typography>
        {normalized.aliasHits.length === 0 ? (
          <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic', mt: 0.75 }}>
            No direct alias match — this line is resolved by the vector, fuzzy, edit-distance and BM25 signals alone.
          </Typography>
        ) : (
          <Table size="small" sx={{ mt: 0.75 }}>
            <TableHead>
              <TableRow>
                <TableCell>Alias</TableCell>
                <TableCell>Resolves to</TableCell>
                <TableCell width={110}>Script</TableCell>
                <TableCell width={126}>Match type</TableCell>
                <TableCell width={80}>Weight</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {normalized.aliasHits.slice(0, 8).map((hit) => (
                <TableRow key={`${hit.productId}-${hit.alias}`}>
                  <TableCell>
                    <Typography sx={{ fontSize: '0.86rem' }}>{hit.alias}</Typography>
                  </TableCell>
                  <TableCell>{hit.canonicalName}</TableCell>
                  <TableCell>
                    <Typography variant="caption" sx={{ fontFamily: MONO }}>
                      {hit.script}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      variant="outlined"
                      color={hit.matchType === 'exact' ? 'success' : hit.matchType === 'token' ? 'default' : 'info'}
                      label={hit.matchType}
                    />
                  </TableCell>
                  <TableCell>
                    <Typography sx={{ fontFamily: MONO, fontSize: '0.78rem' }}>{hit.weight.toFixed(2)}</Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>

      <Divider />

      {/* --- Retrieval --------------------------------------------------- */}
      <Box>
        <Typography variant="overline">
          4 · Hybrid retrieval — top {retrieval?.candidates.length ?? 0} candidates
        </Typography>
        {retrieval && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' },
              gap: 1,
              mt: 0.75,
              mb: 1.5,
            }}
          >
            <StatTile label="Alias hits" value={retrieval.stats.aliasHits} hint="Products reachable through the alias dictionary" />
            <StatTile label="Vector hits" value={retrieval.stats.vectorHits} hint="Nearest neighbours returned by the vector index" tone="info" />
            <StatTile label="Lexical scanned" value={retrieval.stats.lexicalScanned} hint="Products scored by fuzzy / edit distance / BM25" />
            <StatTile label="Union" value={retrieval.stats.unionSize} hint="Distinct products scored after merging the three retrievers" />
            <StatTile label="Latency" value={`${retrieval.latencyMs}ms`} tone="success" />
          </Box>
        )}
        <CandidateTable candidates={retrieval?.candidates ?? []} chosenProductId={item?.productId ?? null} />
      </Box>

      {/* --- Arbitration ------------------------------------------------- */}
      {item && (
        <Box>
          <Typography variant="overline">5 · Arbitration &amp; final confidence</Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
              gap: 1,
              mt: 0.75,
            }}
          >
            <StatTile label="Final product" value={item.product ?? 'not matched'} tone={item.product ? 'success' : 'error'} />
            <StatTile
              label="Final confidence"
              value={item.confidence.toFixed(4)}
              tone={item.confidence >= 0.75 ? 'success' : item.confidence >= 0.55 ? 'warning' : 'error'}
            />
            <StatTile label="Status" value={item.status} />
            <StatTile label="Verdict" value={item.verdict.replaceAll('_', ' ')} tone={item.verdict.startsWith('llm_overridden') ? 'warning' : 'default'} />
          </Box>

          {arbitrationNote && (
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                mt: 1.25,
                p: 1.25,
                borderRadius: 2,
                fontFamily: MONO,
                lineHeight: 1.7,
                color: '#CBD5E1',
                backgroundColor: SURFACE.canvas,
                border: `1px solid ${SURFACE.hairline}`,
              }}
            >
              {arbitrationNote}
            </Typography>
          )}

          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1.25 }}>
            {item.reason}
          </Typography>
        </Box>
      )}
    </Stack>
  );
}
