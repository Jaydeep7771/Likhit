/** Standard panel chrome: icon, title, optional subtitle and right-hand slot. */
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { SURFACE } from '../../theme';

interface SectionCardProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  /** Removes body padding, for panels whose child is a full-bleed table. */
  flush?: boolean;
  sx?: object;
}

export function SectionCard({ title, subtitle, icon, action, children, flush, sx }: SectionCardProps) {
  return (
    <Paper sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', ...sx }}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.5}
        sx={{
          px: 2.25,
          py: 1.75,
          borderBottom: `1px solid ${SURFACE.hairline}`,
          backgroundColor: 'rgba(255,255,255,0.015)',
        }}
      >
        {icon && (
          <Box
            sx={{
              display: 'grid',
              placeItems: 'center',
              width: 32,
              height: 32,
              borderRadius: 2,
              color: 'primary.light',
              backgroundColor: 'rgba(99,102,241,0.14)',
              border: '1px solid rgba(99,102,241,0.24)',
              '& svg': { fontSize: 18 },
            }}
          >
            {icon}
          </Box>
        )}
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="h3" noWrap>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {action}
      </Stack>
      <Box sx={{ p: flush ? 0 : 2.25, flex: 1, minHeight: 0 }}>{children}</Box>
    </Paper>
  );
}
