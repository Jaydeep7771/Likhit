/** Compact metric tile used in the header strip and the debug summary. */
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { MONO } from '../../theme';

interface StatTileProps {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: 'default' | 'success' | 'warning' | 'error' | 'info';
  icon?: ReactNode;
}

const TONES: Record<NonNullable<StatTileProps['tone']>, string> = {
  default: '#E8EDF7',
  success: '#34D399',
  warning: '#FBBF24',
  error: '#F87171',
  info: '#22D3EE',
};

export function StatTile({ label, value, hint, tone = 'default', icon }: StatTileProps) {
  const body = (
    <Paper sx={{ px: 1.75, py: 1.25, minWidth: 0, height: '100%' }}>
      <Stack direction="row" spacing={1} alignItems="center">
        {icon && <Box sx={{ color: TONES[tone], display: 'grid', '& svg': { fontSize: 17 } }}>{icon}</Box>}
        <Box sx={{ minWidth: 0 }}>
          <Typography
            sx={{ fontSize: '0.64rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary', fontWeight: 650 }}
            noWrap
          >
            {label}
          </Typography>
          <Typography sx={{ fontFamily: MONO, fontSize: '0.92rem', fontWeight: 600, color: TONES[tone] }} noWrap>
            {value}
          </Typography>
        </Box>
      </Stack>
    </Paper>
  );

  return hint ? <Tooltip title={hint}>{body}</Tooltip> : body;
}
