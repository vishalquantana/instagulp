import { UrlInput } from './components/UrlInput.js';
import { Progress } from './components/Progress.js';
import { Gallery } from './components/Gallery.js';
import { useScrapeJob } from './hooks/useScrapeJob.js';

export function App() {
  const job = useScrapeJob();

  const isRunning = job.stage !== 'idle' && job.stage !== 'complete' && job.stage !== 'error';

  return (
    <div>
      <header style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '4px' }}>
          Instagulp
        </h1>
        <p style={{ color: '#666' }}>
          Paste an Instagram profile URL to download and preview media
        </p>
      </header>

      <UrlInput onSubmit={job.startScrape} disabled={isRunning} />

      <Progress
        stage={job.stage}
        progress={job.progress}
        providerName={job.providerName}
        error={job.error}
        errorDetails={job.errorDetails}
      />

      <Gallery media={job.media} />

      {(job.stage === 'complete' || job.stage === 'error') && (
        <button
          onClick={job.reset}
          style={{
            marginTop: '24px',
            padding: '10px 20px',
            borderRadius: '8px',
            border: '1px solid #333',
            background: 'transparent',
            color: '#e5e5e5',
            cursor: 'pointer',
            fontSize: '14px',
          }}
        >
          Scrape Another Profile
        </button>
      )}
    </div>
  );
}
