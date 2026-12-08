/** One stage in the vertical pipeline tracker. */
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { motion } from 'framer-motion';
import type { StageReport, StageStatus } from '../../api/types';
import { MONO, SURFACE } from '../../theme';

interface StageNodeProps {
  label: string;
  blurb: string;
  report: StageReport | undefined;
  isLast: boolean;
  /** 1-based position, shown while the stage is still pending. */
  position: number;
}

const COLORS: Record<StageStatus, string> = {
  pending: 'rgba(148,163,184,0.42)',
  running: '#818CF8',
  done: '#34D399',
  error: '#F87171',
  skipped: 'rgba(148,163,184,0.42)',
};

export function StageNode({ label, blurb, report, isLast, position }: StageNodeProps) {
  const status: StageStatus = report?.status ?? 'pending';
  const color = COLORS[status];
  const active = status === 'running';

  return (
    <Stack direction="row" spacing={1.75} sx={{ position: 'relative' }}>
      {/* Marker + connector */}
      <Stack alignItems="center" sx={{ width: 28, flexShrink: 0 }}>
        <Box
          component={motion.div}
          animate={
            active
              ? { scale: [1, 1.13, 1], boxShadow: [`0 0 0 0 ${color}00`, `0 0 0 7px ${color}22`, `0 0 0 0 ${color}00`] }
              : { scale: 1 }
          }
          transition={active ? { duration: 1.5, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.3 }}
          sx={{
            width: 26,
            height: 26,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            border: `2px solid ${color}`,
            backgroundColor: status === 'done' ? `${color}1F` : status === 'error' ? `${color}1F` : SURFACE.raised,
            color,
            flexShrink: 0,
          }}
        >
          {status === 'done' && <CheckRoundedIcon sx={{ fontSize: 15 }} />}
          {status === 'error' && <ErrorOutlineRoundedIcon sx={{ fontSize: 15 }} />}
          {(status === 'pending' || status === 'skipped') && (
            <Typography sx={{ fontFamily: MONO, fontSize: '0.64rem', lineHeight: 1 }}>{position}</Typography>
          )}
          {active && (
            <Box
              component={motion.div}
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
              sx={{
                width: 11,
                height: 11,
                borderRadius: '50%',
                border: `2px solid ${color}`,
                borderTopColor: 'transparent',
              }}
            />
          )}
        </Box>

        {!isLast && (
          <Box sx={{ position: 'relative', width: 2, flex: 1, minHeight: 26, backgroundColor: 'rgba(148,163,184,0.18)' }}>
            {/* The fill advances only when the stage above has completed. */}
            <Box
              component={motion.div}
              initial={{ height: 0 }}
              animate={{ height: status === 'done' ? '100%' : status === 'running' ? '45%' : 0 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
              sx={{ position: 'absolute', inset: 0, backgroundColor: color, borderRadius: 999 }}
            />
          </Box>
        )}
      </Stack>

      {/* Copy */}
      <Box sx={{ pb: isLast ? 0 : 2.25, minWidth: 0, flex: 1 }}>
        <Stack direction="row" spacing={1} alignItems="baseline" sx={{ flexWrap: 'wrap' }}>
          <Typography
            variant="h4"
            sx={{ color: status === 'pending' ? 'text.disabled' : 'text.primary', transition: 'color 300ms' }}
          >
            {label}
          </Typography>
          {report?.latencyMs !== null && report?.latencyMs !== undefined && (
            <Typography sx={{ fontFamily: MONO, fontSize: '0.66rem', color }}>{report.latencyMs}ms</Typography>
          )}
        </Stack>

        <Typography variant="caption" sx={{ display: 'block', color: 'text.disabled' }}>
          {blurb}
        </Typography>

        {(report?.detail || report?.error) && (
          <Box
            component={motion.div}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                mt: 0.5,
                fontFamily: MONO,
                fontSize: '0.68rem',
                color: status === 'error' ? 'error.main' : 'text.secondary',
                wordBreak: 'break-word',
              }}
            >
              {report.error ?? report.detail}
            </Typography>
          </Box>
        )}
      </Box>
    </Stack>
  );
}
