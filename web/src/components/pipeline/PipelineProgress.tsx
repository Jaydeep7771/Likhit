/**
 * Live pipeline tracker.
 *
 * Driven by real SSE `stage` frames, so the timings shown are the timings that
 * happened. The six stages are rendered up-front in their canonical order,
 * which means the architecture is legible before you ever press Run.
 */
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { STAGE_ORDER, usePipelineStore } from '../../store/pipelineStore';
import { MONO } from '../../theme';
import { SectionCard } from '../common/SectionCard';
import { StageNode } from './StageNode';

export function PipelineProgress() {
  const stages = usePipelineStore((state) => state.stages);
  const status = usePipelineStore((state) => state.status);
  const result = usePipelineStore((state) => state.result);

  const completed = STAGE_ORDER.filter((stage) => stages[stage.id]?.status === 'done').length;
  const progress = (completed / STAGE_ORDER.length) * 100;

  return (
    <SectionCard
      title="Pipeline"
      subtitle={`${completed}/${STAGE_ORDER.length} stages complete`}
      icon={<AccountTreeRoundedIcon />}
      action={
        result ? (
          <Typography sx={{ fontFamily: MONO, fontSize: '0.74rem', color: 'success.main' }}>
            {result.totalLatencyMs}ms total
          </Typography>
        ) : undefined
      }
    >
      <Stack spacing={2.25}>
        <Box>
          <LinearProgress
            variant={status === 'running' && completed === 0 ? 'indeterminate' : 'determinate'}
            value={progress}
            color={status === 'error' ? 'error' : status === 'done' ? 'success' : 'primary'}
          />
        </Box>

        <Box>
          {STAGE_ORDER.map((stage, index) => (
            <StageNode
              key={stage.id}
              label={stage.label}
              blurb={stage.blurb}
              report={stages[stage.id]}
              isLast={index === STAGE_ORDER.length - 1}
              position={index + 1}
            />
          ))}
        </Box>
      </Stack>
    </SectionCard>
  );
}
