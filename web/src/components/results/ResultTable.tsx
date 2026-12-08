/**
 * Final output table.
 *
 * Rows stream in as `item` frames arrive, so the table fills line by line
 * rather than appearing all at once. Clicking a row selects that line in the
 * developer debug panel, which is the main way to go from "this answer looks
 * wrong" to "here is the score that caused it".
 */
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { AnimatePresence, motion } from 'framer-motion';
import { Fragment, useState } from 'react';
import type { RecognizedItem } from '../../api/types';
import { useHealth } from '../../hooks/useHealth';
import { usePipelineStore } from '../../store/pipelineStore';
import { MONO, SURFACE } from '../../theme';
import { SectionCard } from '../common/SectionCard';
import { ConfidenceMeter } from './ConfidenceMeter';
import { VerdictChip } from './VerdictChip';

const STATUS_TONE = {
  resolved: { color: 'success' as const, label: 'Resolved' },
  ambiguous: { color: 'warning' as const, label: 'Ambiguous' },
  unmatched: { color: 'error' as const, label: 'Needs review' },
};

export function ResultTable() {
  const items = usePipelineStore((state) => state.items);
  const status = usePipelineStore((state) => state.status);
  const selectedLine = usePipelineStore((state) => state.selectedLine);
  const selectLine = usePipelineStore((state) => state.selectLine);
  const { data: health } = useHealth();

  const [expanded, setExpanded] = useState<number | null>(null);

  const resolved = items.filter((item) => item.status === 'resolved').length;
  const review = items.filter((item) => item.status !== 'resolved').length;

  return (
    <SectionCard
      title="Recognised items"
      subtitle={
        items.length === 0
          ? 'Run the pipeline to populate this table'
          : `${resolved} resolved · ${review} needing review · ${items.length} line(s)`
      }
      icon={<FactCheckRoundedIcon />}
      flush
    >
      {items.length === 0 ? (
        <Box sx={{ py: 6, textAlign: 'center', px: 3 }}>
          <Typography variant="body2" color="text.secondary">
            {status === 'running' ? 'Waiting for the first recognised line…' : 'No results yet.'}
          </Typography>
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.75 }}>
            Every row here is a product that exists in the knowledge base — the pipeline cannot return anything else.
          </Typography>
        </Box>
      ) : (
        <TableContainer>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell width={34} />
                <TableCell width={44}>#</TableCell>
                <TableCell>Handwritten</TableCell>
                <TableCell>Product</TableCell>
                <TableCell width={104}>Quantity</TableCell>
                <TableCell width={104}>Confidence</TableCell>
                <TableCell width={116}>Status</TableCell>
                <TableCell width={170}>Arbitration</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <AnimatePresence initial={false}>
                {items.map((item) => (
                  <ResultRow
                    key={item.lineIndex}
                    item={item}
                    selected={selectedLine === item.lineIndex}
                    expanded={expanded === item.lineIndex}
                    threshold={health?.decision.minAcceptConfidence}
                    onSelect={() => selectLine(item.lineIndex)}
                    onToggle={() => setExpanded(expanded === item.lineIndex ? null : item.lineIndex)}
                  />
                ))}
              </AnimatePresence>
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </SectionCard>
  );
}

interface ResultRowProps {
  item: RecognizedItem;
  selected: boolean;
  expanded: boolean;
  threshold: number | undefined;
  onSelect: () => void;
  onToggle: () => void;
}

function ResultRow({ item, selected, expanded, threshold, onSelect, onToggle }: ResultRowProps) {
  const tone = STATUS_TONE[item.status];

  return (
    <Fragment>
      <TableRow
        component={motion.tr}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        hover
        onClick={onSelect}
        sx={{
          cursor: 'pointer',
          backgroundColor: selected ? 'rgba(99,102,241,0.09)' : undefined,
          borderLeft: selected ? '2px solid' : '2px solid transparent',
          borderLeftColor: selected ? 'primary.main' : 'transparent',
          '& > *': { borderBottom: expanded ? 'none' : undefined },
        }}
      >
        <TableCell>
          <IconButton
            size="small"
            onClick={(event) => {
              event.stopPropagation();
              onToggle();
            }}
            aria-label={expanded ? 'Hide reasoning' : 'Show reasoning'}
          >
            <ExpandMoreRoundedIcon
              sx={{ fontSize: 18, transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 220ms' }}
            />
          </IconButton>
        </TableCell>

        <TableCell>
          <Typography sx={{ fontFamily: MONO, fontSize: '0.74rem', color: 'text.disabled' }}>
            {item.lineIndex + 1}
          </Typography>
        </TableCell>

        <TableCell>
          {/* Larger type: the original script is the thing a reviewer compares against. */}
          <Typography sx={{ fontSize: '0.96rem', lineHeight: 1.35 }}>{item.input}</Typography>
          <Typography variant="caption" color="text.disabled">
            {item.language}
          </Typography>
        </TableCell>

        <TableCell>
          {item.product ? (
            <>
              <Typography sx={{ fontWeight: 600, fontSize: '0.88rem' }}>{item.product}</Typography>
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.25 }}>
                {item.brand && <Chip size="small" variant="outlined" color="secondary" label={item.brand} />}
                <Typography variant="caption" color="text.disabled">
                  {item.category}
                </Typography>
              </Stack>
            </>
          ) : (
            <Typography sx={{ color: 'error.main', fontStyle: 'italic', fontSize: '0.85rem' }}>
              Not matched
            </Typography>
          )}
        </TableCell>

        <TableCell>
          {item.quantity !== null ? (
            <Typography sx={{ fontFamily: MONO, fontSize: '0.84rem' }}>
              {item.quantity}
              {item.unit ? <Box component="span" sx={{ color: 'secondary.main', ml: 0.5 }}>{item.unit}</Box> : null}
            </Typography>
          ) : (
            <Tooltip title="No quantity was written on this line">
              <Typography sx={{ color: 'text.disabled', fontFamily: MONO, fontSize: '0.84rem' }}>—</Typography>
            </Tooltip>
          )}
          {item.quantity !== null && !item.unit && (
            <Typography variant="caption" sx={{ color: 'warning.main', display: 'block' }}>
              unit missing
            </Typography>
          )}
        </TableCell>

        <TableCell>
          <ConfidenceMeter value={item.confidence} threshold={threshold} />
        </TableCell>

        <TableCell>
          <Chip size="small" label={tone.label} color={tone.color} variant="outlined" />
        </TableCell>

        <TableCell>
          <VerdictChip verdict={item.verdict} />
        </TableCell>
      </TableRow>

      <TableRow>
        <TableCell colSpan={8} sx={{ py: 0, borderBottom: expanded ? undefined : 'none' }}>
          <Collapse in={expanded} timeout="auto" unmountOnExit>
            <Box sx={{ py: 1.75, pl: 5, pr: 2 }}>
              <Typography variant="overline">Why this answer</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5, mb: 1.5 }}>
                {item.reason}
              </Typography>

              {item.alternatives.length > 0 && (
                <>
                  <Typography variant="overline">Runner-up candidates</Typography>
                  <Stack direction="row" spacing={1} sx={{ mt: 0.75 }} flexWrap="wrap" useFlexGap>
                    {item.alternatives.map((alt) => (
                      <Chip
                        key={alt.productId}
                        size="small"
                        variant="outlined"
                        label={`${alt.product} · ${(alt.confidence * 100).toFixed(0)}%`}
                        sx={{ borderColor: SURFACE.hairlineStrong }}
                      />
                    ))}
                  </Stack>
                </>
              )}
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </Fragment>
  );
}
