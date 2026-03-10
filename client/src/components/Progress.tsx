import type { ProgressInfo, JobStage } from '../hooks/useScrapeJob.js';

interface ProgressProps {
  stage: JobStage;
  progress: ProgressInfo | null;
  providerName: string;
  error: string | null;
  errorDetails: string[];
}

const STAGE_LABELS: Record<string, string> = {
  starting: 'Starting...',
  scraping: 'Scraping profile...',
  downloading: 'Downloading media...',
  uploading: 'Uploading to S3...',
  complete: 'Complete!',
  error: 'Failed',
};

export function Progress({ stage, progress, providerName, error, errorDetails }: ProgressProps) {
  if (stage === 'idle') return null;

  const getPercentage = (): number => {
    if (stage === 'complete') return 100;
    if (!progress?.current || !progress?.total) return 0;
    return Math.round((progress.current / progress.total) * 100);
  };

  const pct = getPercentage();

  return (
    <div style={{ marginBottom: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <span style={{ fontWeight: 600 }}>
          {STAGE_LABELS[stage] || stage}
          {providerName ? ` (${providerName})` : ''}
        </span>
        {pct > 0 && <span>{pct}%</span>}
      </div>

      <div style={{
        height: '6px',
        background: '#1a1a1a',
        borderRadius: '3px',
        overflow: 'hidden',
      }}>
        <div style={{
          height: '100%',
          width: `${stage === 'complete' ? 100 : Math.max(pct, 5)}%`,
          background: stage === 'error' ? '#ef4444' : stage === 'complete' ? '#22c55e' : '#3b82f6',
          borderRadius: '3px',
          transition: 'width 0.3s ease',
        }} />
      </div>

      {progress?.message && (
        <p style={{ marginTop: '8px', color: '#999', fontSize: '14px' }}>{progress.message}</p>
      )}

      {error && (
        <div style={{ marginTop: '12px', padding: '12px', background: '#1c1517', borderRadius: '8px', border: '1px solid #442024' }}>
          <p style={{ color: '#ef4444', fontWeight: 600 }}>{error}</p>
          {errorDetails.length > 0 && (
            <ul style={{ marginTop: '8px', paddingLeft: '20px', color: '#999', fontSize: '13px' }}>
              {errorDetails.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
