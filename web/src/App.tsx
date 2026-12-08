/**
 * Dashboard layout.
 *
 * Two columns on wide screens: the control rail (upload + live pipeline) on the
 * left, the output (summary, results, debug trace) on the right. The rail is
 * sticky so the pipeline stays visible while you scroll through a long trace.
 */
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { DebugPanel } from './components/debug/DebugPanel';
import { Header } from './components/layout/Header';
import { SummaryStrip } from './components/layout/SummaryStrip';
import { PipelineProgress } from './components/pipeline/PipelineProgress';
import { ResultTable } from './components/results/ResultTable';
import { UploadCard } from './components/upload/UploadCard';
import { ArchitectureNote } from './components/layout/ArchitectureNote';

export function App() {
  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <Header />

      <Box
        component="main"
        sx={{
          flex: 1,
          px: { xs: 2, md: 3.5 },
          py: { xs: 2, md: 3 },
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(330px, 400px) minmax(0, 1fr)' },
          gap: { xs: 2, md: 2.5 },
          alignItems: 'start',
          maxWidth: 1800,
          mx: 'auto',
          width: '100%',
        }}
      >
        <Stack
          spacing={2.5}
          sx={{
            position: { lg: 'sticky' },
            top: { lg: 96 },
          }}
        >
          <UploadCard />
          <PipelineProgress />
          <ArchitectureNote />
        </Stack>

        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <SummaryStrip />
          <ResultTable />
          <DebugPanel />
        </Stack>
      </Box>
    </Box>
  );
}
