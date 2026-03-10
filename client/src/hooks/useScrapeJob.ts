import { useState, useCallback, useRef, useEffect } from 'react';

export type JobStage = 'idle' | 'starting' | 'scraping' | 'downloading' | 'uploading' | 'complete' | 'error';

export interface MediaItem {
  postId: string;
  mediaType: string;
  s3Url: string;
  caption?: string;
  index: number;
}

export interface ProgressInfo {
  stage: string;
  message: string;
  provider?: string;
  current?: number;
  total?: number;
}

export interface ScrapeJobState {
  jobId: string | null;
  stage: JobStage;
  progress: ProgressInfo | null;
  media: MediaItem[];
  error: string | null;
  errorDetails: string[];
  providerName: string;
  totalMedia: number;
}

export function useScrapeJob() {
  const [state, setState] = useState<ScrapeJobState>({
    jobId: null,
    stage: 'idle',
    progress: null,
    media: [],
    error: null,
    errorDetails: [],
    providerName: '',
    totalMedia: 0,
  });

  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  const startScrape = useCallback(async (url: string) => {
    setState({
      jobId: null,
      stage: 'starting',
      progress: null,
      media: [],
      error: null,
      errorDetails: [],
      providerName: '',
      totalMedia: 0,
    });

    eventSourceRef.current?.close();

    try {
      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      if (!res.ok) {
        const data = await res.json();
        setState((s) => ({ ...s, stage: 'error', error: data.error || 'Request failed' }));
        return;
      }

      const { jobId } = await res.json();
      setState((s) => ({ ...s, jobId }));

      const es = new EventSource(`/api/scrape/${jobId}/stream`);
      eventSourceRef.current = es;

      es.addEventListener('progress', (e) => {
        const data = JSON.parse(e.data);
        setState((s) => ({
          ...s,
          stage: data.stage === 'provider' ? 'scraping' : data.stage,
          progress: data,
          providerName: data.provider || s.providerName,
        }));
      });

      es.addEventListener('media', (e) => {
        const data = JSON.parse(e.data);
        setState((s) => ({
          ...s,
          media: [...s.media, data],
        }));
      });

      es.addEventListener('complete', (e) => {
        const data = JSON.parse(e.data);
        setState((s) => ({
          ...s,
          stage: 'complete',
          providerName: data.provider,
          totalMedia: data.totalMedia,
        }));
        es.close();
      });

      es.addEventListener('error', (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data);
          setState((s) => ({
            ...s,
            stage: 'error',
            error: data.message,
            errorDetails: data.details || [],
          }));
        } catch {
          setState((s) => ({
            ...s,
            stage: 'error',
            error: 'Connection lost',
          }));
        }
        es.close();
      });
    } catch (err) {
      setState((s) => ({
        ...s,
        stage: 'error',
        error: err instanceof Error ? err.message : 'Unknown error',
      }));
    }
  }, []);

  const reset = useCallback(() => {
    eventSourceRef.current?.close();
    setState({
      jobId: null,
      stage: 'idle',
      progress: null,
      media: [],
      error: null,
      errorDetails: [],
      providerName: '',
      totalMedia: 0,
    });
  }, []);

  return { ...state, startScrape, reset };
}
