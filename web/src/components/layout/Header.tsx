/**
 * Application header + capability strip.
 *
 * The chips are not decoration: they tell you which providers are actually
 * answering. A demo that silently runs on mock vision and offline embeddings
 * looks identical to a live one in the result table, so the mode is stated
 * permanently at the top of the screen.
 */
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import TranslateRoundedIcon from '@mui/icons-material/TranslateRounded';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useHealth } from '../../hooks/useHealth';
import { MONO, SURFACE } from '../../theme';

export function Header() {
  const { data: health, isLoading, isError } = useHealth();

  return (
    <Box
      component="header"
      sx={{
        px: { xs: 2, md: 3.5 },
        py: 2.25,
        borderBottom: `1px solid ${SURFACE.hairline}`,
        backdropFilter: 'blur(14px)',
        backgroundColor: 'rgba(8,11,20,0.76)',
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}
    >
      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems={{ lg: 'center' }}>
        <Stack direction="row" spacing={1.75} alignItems="center" sx={{ flex: 1, minWidth: 0 }}>
          <Box
            sx={{
              display: 'grid',
              placeItems: 'center',
              width: 42,
              height: 42,
              borderRadius: 2.5,
              fontSize: 21,
              background: 'linear-gradient(135deg, rgba(99,102,241,0.9), rgba(34,211,238,0.75))',
              boxShadow: '0 8px 28px -10px rgba(99,102,241,0.8)',
            }}
          >
            ✍
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="baseline">
              <Typography variant="h1" sx={{ fontSize: '1.4rem' }}>
                Likhit
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: MONO, color: 'text.disabled' }}>
                v1.0
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary">
              Handwritten product recognition · Gemini Vision + Hybrid Retrieval + LLM Reasoning
            </Typography>
          </Box>
        </Stack>

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ rowGap: 1 }}>
          {isLoading && <Skeleton variant="rounded" width={340} height={26} />}

          {isError && <Chip size="small" color="error" label="Backend unreachable" variant="outlined" />}

          {health && (
            <>
              <Tooltip
                title={
                  health.providers.gemini.live
                    ? `Live Google AI Studio. Vision: ${health.providers.gemini.visionModel}, reasoning: ${health.providers.gemini.reasoningModel}.`
                    : 'No GEMINI_API_KEY. Vision returns a fixed demo transcription and reasoning degrades to retrieval-only.'
                }
              >
                <Chip
                  size="small"
                  icon={<AutoAwesomeRoundedIcon />}
                  color={health.providers.gemini.live ? 'success' : 'warning'}
                  variant="outlined"
                  label={health.providers.gemini.live ? `Gemini live · ${health.providers.gemini.visionModel}` : 'Gemini offline (mock)'}
                />
              </Tooltip>

              <Tooltip title={health.providers.repository.detail}>
                <Chip
                  size="small"
                  icon={<StorageRoundedIcon />}
                  variant="outlined"
                  color={health.providers.repository.name === 'postgres' ? 'success' : 'default'}
                  label={health.providers.repository.name === 'postgres' ? 'Postgres + pgvector' : 'In-memory catalog'}
                />
              </Tooltip>

              <Tooltip
                title={
                  health.catalog.embeddingFallback
                    ? `Embeddings from ${health.catalog.embeddingProvider}. Lexical-semantic only - cross-lingual synonymy is not captured.`
                    : `Embeddings from ${health.catalog.embeddingProvider}.`
                }
              >
                <Chip
                  size="small"
                  icon={<HubRoundedIcon />}
                  variant="outlined"
                  color={health.catalog.embeddingFallback ? 'warning' : 'secondary'}
                  label={health.catalog.embeddingFallback ? 'Offline embeddings' : 'Live embeddings'}
                />
              </Tooltip>

              <Tooltip title={`${health.catalog.aliases} aliases across ${health.catalog.categories} categories`}>
                <Chip
                  size="small"
                  icon={<TranslateRoundedIcon />}
                  variant="outlined"
                  label={`${health.catalog.products} products · ${health.catalog.aliases} aliases`}
                />
              </Tooltip>
            </>
          )}
        </Stack>
      </Stack>
    </Box>
  );
}
