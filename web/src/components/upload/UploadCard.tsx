/**
 * Upload + run control.
 *
 * Drag-and-drop with a click fallback, client-side type/size validation (the
 * server validates again - this is only to give instant feedback), and a
 * preview with the file's own metadata.
 */
import CloudUploadRoundedIcon from '@mui/icons-material/CloudUploadRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import StopRoundedIcon from '@mui/icons-material/StopRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCallback, useRef, useState } from 'react';
import { useRecognition } from '../../hooks/useRecognition';
import { usePipelineStore } from '../../store/pipelineStore';
import { MONO, SURFACE } from '../../theme';
import { SectionCard } from '../common/SectionCard';
import { ImagePreview } from './ImagePreview';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const MAX_BYTES = 12 * 1024 * 1024;

export function UploadCard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const file = usePipelineStore((state) => state.file);
  const setFile = usePipelineStore((state) => state.setFile);
  const reset = usePipelineStore((state) => state.reset);
  const status = usePipelineStore((state) => state.status);
  const runError = usePipelineStore((state) => state.error);

  const { run, cancel, isRunning, canRun } = useRecognition();

  const accept = useCallback(
    (incoming: File | undefined) => {
      if (!incoming) return;
      if (!ACCEPTED.includes(incoming.type)) {
        setLocalError(`Unsupported file type "${incoming.type || 'unknown'}". Use JPEG, PNG, WebP or HEIC.`);
        return;
      }
      if (incoming.size > MAX_BYTES) {
        setLocalError(`Image is ${(incoming.size / 1024 / 1024).toFixed(1)}MB; the limit is 12MB.`);
        return;
      }
      setLocalError(null);
      setFile(incoming);
    },
    [setFile],
  );

  return (
    <SectionCard
      title="Handwritten list"
      subtitle="Upload a photo of a grocery list in any supported script"
      icon={<CloudUploadRoundedIcon />}
      action={
        file ? (
          <Button size="small" startIcon={<RestartAltRoundedIcon />} onClick={reset} color="inherit">
            Clear
          </Button>
        ) : undefined
      }
    >
      <Stack spacing={2}>
        {!file && (
          <Box
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click();
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              accept(event.dataTransfer.files?.[0]);
            }}
            sx={{
              py: 5,
              px: 2,
              textAlign: 'center',
              cursor: 'pointer',
              borderRadius: 3,
              border: '1.5px dashed',
              borderColor: dragging ? 'primary.main' : SURFACE.hairlineStrong,
              backgroundColor: dragging ? 'rgba(99,102,241,0.08)' : 'transparent',
              transition: 'all 180ms ease',
              outline: 'none',
              '&:hover': { borderColor: 'primary.light', backgroundColor: 'rgba(99,102,241,0.05)' },
              '&:focus-visible': { borderColor: 'primary.main', boxShadow: '0 0 0 3px rgba(99,102,241,0.3)' },
            }}
          >
            <CloudUploadRoundedIcon sx={{ fontSize: 38, color: 'primary.light', mb: 1 }} />
            <Typography variant="h4" sx={{ mb: 0.5 }}>
              Drop an image or click to browse
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              JPEG · PNG · WebP · HEIC — up to 12MB
            </Typography>
            <Typography variant="caption" sx={{ display: 'block', mt: 1.25, color: 'text.disabled', fontFamily: MONO }}>
              हिन्दी · ਪੰਜਾਬੀ · ગુજરાતી · বাংলা · English
            </Typography>
          </Box>
        )}

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(',')}
          hidden
          onChange={(event) => accept(event.target.files?.[0])}
        />

        {file && <ImagePreview />}

        {localError && (
          <Alert severity="warning" onClose={() => setLocalError(null)}>
            {localError}
          </Alert>
        )}
        {status === 'error' && runError && <Alert severity="error">{runError}</Alert>}

        <Stack direction="row" spacing={1.25}>
          <Button
            fullWidth
            variant="contained"
            size="large"
            disabled={!canRun}
            onClick={run}
            startIcon={isRunning ? <CircularProgress size={16} color="inherit" /> : <PlayArrowRoundedIcon />}
          >
            {isRunning ? 'Running pipeline…' : status === 'done' ? 'Run again' : 'Run recognition'}
          </Button>
          {isRunning && (
            <Button variant="outlined" color="inherit" onClick={cancel} startIcon={<StopRoundedIcon />}>
              Stop
            </Button>
          )}
        </Stack>
      </Stack>
    </SectionCard>
  );
}
