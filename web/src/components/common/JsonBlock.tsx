/** Monospaced, scrollable, copyable JSON viewer for the debug panel. */
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import DoneRoundedIcon from '@mui/icons-material/DoneRounded';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { MONO, SURFACE } from '../../theme';

interface JsonBlockProps {
  value: unknown;
  maxHeight?: number;
  /** Render a raw string as-is instead of re-serialising it. */
  asText?: boolean;
  emptyLabel?: string;
}

export function JsonBlock({ value, maxHeight = 340, asText, emptyLabel = 'Nothing to show yet.' }: JsonBlockProps) {
  const [copied, setCopied] = useState(false);

  const text =
    value === null || value === undefined
      ? ''
      : asText && typeof value === 'string'
        ? value
        : safeStringify(value);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard blocked (non-secure context); silently ignore */
    }
  };

  if (!text) {
    return (
      <Typography variant="caption" color="text.disabled" sx={{ fontStyle: 'italic' }}>
        {emptyLabel}
      </Typography>
    );
  }

  return (
    <Box sx={{ position: 'relative' }}>
      <Tooltip title={copied ? 'Copied' : 'Copy'}>
        <IconButton
          size="small"
          onClick={copy}
          sx={{ position: 'absolute', top: 6, right: 6, zIndex: 1, backgroundColor: SURFACE.overlay }}
        >
          {copied ? <DoneRoundedIcon fontSize="small" color="success" /> : <ContentCopyRoundedIcon fontSize="small" />}
        </IconButton>
      </Tooltip>
      <Box
        component="pre"
        sx={{
          m: 0,
          p: 1.5,
          pr: 5,
          maxHeight,
          overflow: 'auto',
          fontFamily: MONO,
          fontSize: '0.72rem',
          lineHeight: 1.65,
          color: '#CBD5E1',
          backgroundColor: SURFACE.canvas,
          border: `1px solid ${SURFACE.hairline}`,
          borderRadius: 2,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {text}
      </Box>
    </Box>
  );
}

/** Guards against circular structures, which crash JSON.stringify. */
function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? '';
  } catch {
    return String(value);
  }
}
