/**
 * Recognition endpoints.
 *
 *   POST /api/recognize         -> one JSON document with the full trace
 *   POST /api/recognize/stream  -> Server-Sent Events, one frame per stage
 *
 * Both call the identical `PipelineService.run`. The streaming variant exists
 * so the animated pipeline in the UI reflects real stage timings rather than
 * guessed ones - an animation that lies about progress is worse than none.
 */
import { Router, type Request } from 'express';
import multer from 'multer';
import { appConfig } from '../config/index.js';
import { AppError } from '../core/errors.js';
import { createLogger } from '../core/logger.js';
import type { ImagePayload } from '../modules/gemini/index.js';
import type { PipelineEvent } from '../types/domain.js';
import type { Container } from '../services/container.js';

const log = createLogger('route:recognize');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

/**
 * Memory storage, not disk: handwritten list photos are a few MB, they are
 * forwarded straight to the model, and nothing downstream needs a file path.
 * It also means no temp files to clean up or leak.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: appConfig.maxUploadBytes, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      callback(new AppError('UNSUPPORTED_MEDIA_TYPE', `Unsupported image type: ${file.mimetype}`));
      return;
    }
    callback(null, true);
  },
});

function toImagePayload(req: Request): ImagePayload {
  const file = req.file;
  if (!file) {
    throw new AppError('BAD_REQUEST', 'No image uploaded. Send multipart/form-data with field name "image".');
  }
  if (file.size === 0) {
    throw new AppError('BAD_REQUEST', 'Uploaded image is empty.');
  }
  return {
    buffer: file.buffer,
    mimeType: file.mimetype.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.mimetype.toLowerCase(),
    filename: file.originalname || 'upload',
  };
}

export function createRecognizeRouter(container: Container): Router {
  const router = Router();

  router.post('/recognize', upload.single('image'), async (req, res, next) => {
    try {
      const result = await container.pipeline.run(toImagePayload(req));
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  router.post('/recognize/stream', upload.single('image'), async (req, res, next) => {
    let image: ImagePayload;
    try {
      image = toImagePayload(req);
    } catch (error) {
      next(error);
      return;
    }

    // SSE handshake. `X-Accel-Buffering` disables nginx buffering, which would
    // otherwise hold every frame until the response completes and defeat the
    // entire point of streaming.
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(': likhit pipeline stream open\n\n');

    // A heartbeat keeps intermediaries from closing an idle connection during
    // a slow vision call.
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 15_000);

    // Disconnect detection must listen on the RESPONSE, not the request.
    // Since Node 16, `req` emits 'close' as soon as the request body has been
    // fully read - which multer does immediately - so `req.on('close')` would
    // flag every healthy client as gone and silently truncate the stream after
    // the first few frames. `res` emits 'close' only when the response ends or
    // the connection actually drops.
    let clientGone = false;
    res.on('close', () => {
      clientGone = true;
      clearInterval(heartbeat);
    });

    const send = (event: PipelineEvent) => {
      if (clientGone || res.writableEnded) return;
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await container.pipeline.run(image, send);
    } catch (error) {
      const appError = AppError.from(error);
      log.error('streaming pipeline failed', { code: appError.code, message: appError.message });
      send({ type: 'error', message: appError.message, code: appError.code });
    } finally {
      clearInterval(heartbeat);
      if (!res.writableEnded) res.end();
    }
  });

  return router;
}
