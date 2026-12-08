/**
 * Design system.
 *
 * One dark theme, built around a deep slate canvas with indigo (pipeline /
 * primary) and cyan (retrieval / data) accents. Semantic colours do real work
 * here: confidence, stage status and arbitration verdicts all map onto
 * success/warning/error so the dashboard is readable at a glance without
 * reading any labels.
 */
import { createTheme, type ThemeOptions } from '@mui/material/styles';

export const SURFACE = {
  canvas: '#080B14',
  raised: '#0F1422',
  overlay: '#161D2E',
  hairline: 'rgba(148, 163, 184, 0.14)',
  hairlineStrong: 'rgba(148, 163, 184, 0.26)',
} as const;

/** Per-signal colours, reused by every score bar and legend in the app. */
export const SIGNAL_COLORS = {
  alias: '#818CF8',
  vector: '#22D3EE',
  fuzzy: '#34D399',
  editDistance: '#FBBF24',
  bm25: '#F472B6',
  hybrid: '#A78BFA',
} as const;

export type SignalKey = keyof typeof SIGNAL_COLORS;

const options: ThemeOptions = {
  palette: {
    mode: 'dark',
    primary: { main: '#6366F1', light: '#818CF8', dark: '#4338CA', contrastText: '#FFFFFF' },
    secondary: { main: '#22D3EE', light: '#67E8F9', dark: '#0E7490', contrastText: '#06121A' },
    success: { main: '#34D399', dark: '#059669' },
    warning: { main: '#FBBF24', dark: '#B45309' },
    error: { main: '#F87171', dark: '#B91C1C' },
    info: { main: '#A78BFA' },
    background: { default: SURFACE.canvas, paper: SURFACE.raised },
    text: { primary: '#E8EDF7', secondary: '#94A3B8', disabled: '#64748B' },
    divider: SURFACE.hairline,
  },
  shape: { borderRadius: 14 },
  typography: {
    fontFamily: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
    h1: { fontSize: '1.9rem', fontWeight: 700, letterSpacing: '-0.025em' },
    h2: { fontSize: '1.45rem', fontWeight: 650, letterSpacing: '-0.02em' },
    h3: { fontSize: '1.1rem', fontWeight: 650, letterSpacing: '-0.015em' },
    h4: { fontSize: '0.95rem', fontWeight: 600 },
    subtitle2: { fontSize: '0.8rem', fontWeight: 600, color: '#94A3B8' },
    body2: { fontSize: '0.85rem', lineHeight: 1.6 },
    caption: { fontSize: '0.74rem', lineHeight: 1.5 },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
    // Used for every number, id and code fragment in the debug panel.
    overline: {
      fontFamily: '"JetBrains Mono", ui-monospace, monospace',
      fontSize: '0.68rem',
      fontWeight: 500,
      letterSpacing: '0.06em',
      textTransform: 'uppercase',
      color: '#64748B',
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          // A faint two-point gradient keeps a large dark surface from reading
          // as flat black without introducing a second background colour.
          backgroundImage:
            'radial-gradient(1200px 600px at 12% -8%, rgba(99,102,241,0.13), transparent 60%),' +
            'radial-gradient(900px 500px at 92% 0%, rgba(34,211,238,0.09), transparent 55%)',
          backgroundAttachment: 'fixed',
        },
        '*::-webkit-scrollbar': { width: 9, height: 9 },
        '*::-webkit-scrollbar-track': { background: 'transparent' },
        '*::-webkit-scrollbar-thumb': {
          background: 'rgba(148,163,184,0.26)',
          borderRadius: 8,
        },
        '*::-webkit-scrollbar-thumb:hover': { background: 'rgba(148,163,184,0.42)' },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          border: `1px solid ${SURFACE.hairline}`,
          backgroundColor: SURFACE.raised,
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 10, paddingInline: 18 } },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600, fontSize: '0.72rem' },
        sizeSmall: { height: 22 },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: {
        tooltip: {
          backgroundColor: SURFACE.overlay,
          border: `1px solid ${SURFACE.hairlineStrong}`,
          fontSize: '0.75rem',
          maxWidth: 360,
          padding: '8px 10px',
        },
        arrow: { color: SURFACE.overlay },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottomColor: SURFACE.hairline, fontSize: '0.84rem' },
        head: {
          fontWeight: 650,
          fontSize: '0.72rem',
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: '#94A3B8',
          backgroundColor: 'rgba(255,255,255,0.015)',
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        // The default track is a tint of the bar colour, so an empty
        // determinate bar reads as a full one. Force a neutral track.
        root: { borderRadius: 999, height: 6, backgroundColor: 'rgba(148,163,184,0.16)' },
        bar: { borderRadius: 999 },
      },
    },
    MuiAccordion: {
      styleOverrides: {
        root: { '&:before': { display: 'none' }, backgroundImage: 'none' },
      },
    },
  },
};

export const theme = createTheme(options);

/** Confidence -> semantic colour. The thresholds mirror the server's policy. */
export function confidenceColor(confidence: number): 'success' | 'warning' | 'error' {
  if (confidence >= 0.75) return 'success';
  if (confidence >= 0.55) return 'warning';
  return 'error';
}

export const MONO = '"JetBrains Mono", ui-monospace, monospace';
