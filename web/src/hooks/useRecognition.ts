/** Drives a streaming recognition run and keeps the store in step with it. */
import { useCallback, useRef } from 'react';
import { ApiError, recognizeStream } from '../api/client';
import { usePipelineStore } from '../store/pipelineStore';

export function useRecognition() {
  const abortRef = useRef<AbortController | null>(null);

  const file = usePipelineStore((state) => state.file);
  const status = usePipelineStore((state) => state.status);
  const startRun = usePipelineStore((state) => state.startRun);
  const applyEvent = usePipelineStore((state) => state.applyEvent);
  const failRun = usePipelineStore((state) => state.failRun);

  const run = useCallback(async () => {
    if (!file || status === 'running') return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    startRun();

    try {
      await recognizeStream(file, applyEvent, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      failRun(error instanceof ApiError ? `${error.code}: ${error.message}` : (error as Error).message);
    }
  }, [applyEvent, failRun, file, startRun, status]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    failRun('Run cancelled.');
  }, [failRun]);

  return { run, cancel, isRunning: status === 'running', canRun: Boolean(file) && status !== 'running' };
}
