/** Selected image with its metadata. */
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { usePipelineStore } from '../../store/pipelineStore';
import { MONO, SURFACE } from '../../theme';

export function ImagePreview() {
  const file = usePipelineStore((state) => state.file);
  const previewUrl = usePipelineStore((state) => state.previewUrl);

  if (!file || !previewUrl) return null;

  return (
    <Stack spacing={1.25}>
      <Box
        sx={{
          position: 'relative',
          borderRadius: 3,
          overflow: 'hidden',
          border: `1px solid ${SURFACE.hairline}`,
          backgroundColor: SURFACE.canvas,
          // Checkerboard shows through transparent PNGs instead of hiding them.
          backgroundImage:
            'linear-gradient(45deg, rgba(148,163,184,0.06) 25%, transparent 25%, transparent 75%, rgba(148,163,184,0.06) 75%),' +
            'linear-gradient(45deg, rgba(148,163,184,0.06) 25%, transparent 25%, transparent 75%, rgba(148,163,184,0.06) 75%)',
          backgroundSize: '16px 16px',
          backgroundPosition: '0 0, 8px 8px',
        }}
      >
        <Box
          component="img"
          src={previewUrl}
          alt={`Preview of ${file.name}`}
          sx={{ display: 'block', width: '100%', maxHeight: 260, objectFit: 'contain' }}
        />
      </Box>

      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
        <Typography variant="caption" sx={{ fontFamily: MONO, color: 'text.secondary', flex: 1, minWidth: 0 }} noWrap>
          {file.name}
        </Typography>
        <Chip size="small" variant="outlined" label={formatBytes(file.size)} />
        <Chip size="small" variant="outlined" label={file.type.replace('image/', '').toUpperCase()} />
      </Stack>
    </Stack>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
