/**
 * Developer debug panel.
 *
 * Shows, for one request: the raw Gemini responses, detected languages, every
 * extracted line, the normalization trace, alias matches, all five retrieval
 * signals (normalised and raw), the fused hybrid score, the full Top-K
 * candidate set, the model's reasoning, the arbitration ledger and the final
 * calibrated confidence.
 *
 * It exists because a hybrid retrieval system without this panel is
 * unmaintainable: when a line resolves wrongly you need to see which of five
 * signals misfired, and no log line can show you that as fast as a table can.
 */
import BugReportRoundedIcon from '@mui/icons-material/BugReportRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { usePipelineStore } from '../../store/pipelineStore';
import { MONO, SURFACE } from '../../theme';
import { JsonBlock } from '../common/JsonBlock';
import { SectionCard } from '../common/SectionCard';
import { LineInspector } from './LineInspector';
import { ProvidersPanel } from './ProvidersPanel';
import { ReasoningPanel } from './ReasoningPanel';
import { VisionPanel } from './VisionPanel';

type TabKey = 'line' | 'vision' | 'reasoning' | 'providers' | 'raw';

export function DebugPanel() {
  const [tab, setTab] = useState<TabKey>('line');

  const vision = usePipelineStore((state) => state.vision);
  const normalizedLines = usePipelineStore((state) => state.normalizedLines);
  const retrieval = usePipelineStore((state) => state.retrieval);
  const items = usePipelineStore((state) => state.items);
  const result = usePipelineStore((state) => state.result);
  const selectedLine = usePipelineStore((state) => state.selectedLine);
  const selectLine = usePipelineStore((state) => state.selectLine);

  // Default to the first line so the panel is never empty once data exists.
  const activeLine = selectedLine ?? normalizedLines[0]?.index ?? null;

  const active = useMemo(() => {
    if (activeLine === null) return null;
    return {
      extracted: vision?.lines.find((line) => line.index === activeLine),
      normalized: normalizedLines.find((line) => line.index === activeLine),
      retrieval: retrieval[activeLine],
      item: items.find((item) => item.lineIndex === activeLine),
      note: result?.debug.arbitration.find((entry) => entry.lineIndex === activeLine)?.note,
    };
  }, [activeLine, items, normalizedLines, result, retrieval, vision]);

  const downloadTrace = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `likhit-trace-${result.requestId}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const hasData = normalizedLines.length > 0 || vision !== null;

  return (
    <SectionCard
      title="Developer debug panel"
      subtitle={
        result
          ? `request ${result.requestId.slice(0, 8)} · ${result.totalLatencyMs}ms · ${result.items.length} line(s)`
          : 'Full pipeline trace: every signal, score and model response'
      }
      icon={<BugReportRoundedIcon />}
      action={
        result ? (
          <Tooltip title="Download the complete trace as JSON — useful as a regression fixture">
            <Button size="small" startIcon={<DownloadRoundedIcon />} onClick={downloadTrace} color="inherit">
              Export trace
            </Button>
          </Tooltip>
        ) : undefined
      }
      flush
    >
      {!hasData ? (
        <Box sx={{ py: 5, px: 3, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Run the pipeline to populate the trace.
          </Typography>
        </Box>
      ) : (
        <>
          <Box sx={{ borderBottom: `1px solid ${SURFACE.hairline}`, px: 1 }}>
            <Tabs value={tab} onChange={(_event, value: TabKey) => setTab(value)} variant="scrollable" scrollButtons="auto">
              <Tab value="line" label="Line inspector" />
              <Tab value="vision" label="Vision (OCR)" />
              <Tab value="reasoning" label="Reasoning & arbitration" />
              <Tab value="providers" label="Providers & weights" />
              <Tab value="raw" label="Raw trace" />
            </Tabs>
          </Box>

          <Box sx={{ p: 2.25 }}>
            {tab === 'line' && (
              <Stack spacing={2}>
                <Box>
                  <Typography variant="overline">Select a line</Typography>
                  <Stack direction="row" spacing={0.75} sx={{ mt: 0.75, flexWrap: 'wrap' }} useFlexGap>
                    {normalizedLines.map((line) => {
                      const item = items.find((candidate) => candidate.lineIndex === line.index);
                      const tone =
                        item?.status === 'resolved'
                          ? 'success'
                          : item?.status === 'ambiguous'
                            ? 'warning'
                            : item?.status === 'unmatched'
                              ? 'error'
                              : undefined;
                      return (
                        <Chip
                          key={line.index}
                          size="small"
                          onClick={() => selectLine(line.index)}
                          color={activeLine === line.index ? 'primary' : tone}
                          variant={activeLine === line.index ? 'filled' : 'outlined'}
                          label={
                            <Box component="span" sx={{ display: 'inline-flex', gap: 0.75, alignItems: 'baseline' }}>
                              <Box component="span" sx={{ fontFamily: MONO, opacity: 0.65 }}>
                                {line.index + 1}
                              </Box>
                              <Box component="span">{line.original}</Box>
                            </Box>
                          }
                          sx={{ height: 26 }}
                        />
                      );
                    })}
                  </Stack>
                </Box>

                <LineInspector
                  extracted={active?.extracted}
                  normalized={active?.normalized}
                  retrieval={active?.retrieval}
                  item={active?.item}
                  arbitrationNote={active?.note}
                />
              </Stack>
            )}

            {tab === 'vision' && <VisionPanel vision={vision} />}

            {tab === 'reasoning' && (
              <ReasoningPanel reasoning={result?.debug.reasoning ?? null} arbitration={result?.debug.arbitration ?? null} />
            )}

            {tab === 'providers' && <ProvidersPanel trace={result?.debug ?? null} />}

            {tab === 'raw' && (
              <Stack spacing={2}>
                <Box>
                  <Typography variant="overline">Complete recognition result</Typography>
                  <Box sx={{ mt: 0.75 }}>
                    <JsonBlock value={result} maxHeight={640} emptyLabel="The full trace arrives when the run completes." />
                  </Box>
                </Box>
              </Stack>
            )}
          </Box>
        </>
      )}
    </SectionCard>
  );
}
