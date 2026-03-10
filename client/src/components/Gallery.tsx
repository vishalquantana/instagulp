import { useState } from 'react';
import type { MediaItem } from '../hooks/useScrapeJob.js';

interface GalleryProps {
  media: MediaItem[];
}

export function Gallery({ media }: GalleryProps) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  if (media.length === 0) return null;

  const handleCopy = (url: string, index: number) => {
    navigator.clipboard.writeText(url);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div>
      <h2 style={{ marginBottom: '16px', fontSize: '20px' }}>
        Media ({media.length} items)
      </h2>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
        gap: '16px',
      }}>
        {media.map((item, i) => (
          <div key={`${item.postId}-${i}`} style={{
            background: '#1a1a1a',
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid #222',
          }}>
            <div style={{ aspectRatio: '1', overflow: 'hidden', background: '#111' }}>
              {item.mediaType === 'video' ? (
                <video
                  src={item.s3Url}
                  controls
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <img
                  src={item.s3Url}
                  alt={item.caption || 'Instagram post'}
                  loading="lazy"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </div>
            <div style={{ padding: '12px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: item.caption ? '8px' : 0,
              }}>
                <span style={{
                  fontSize: '12px',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  background: item.mediaType === 'video' ? '#7c3aed' : '#2563eb',
                  color: '#fff',
                  textTransform: 'uppercase',
                  fontWeight: 600,
                }}>
                  {item.mediaType}
                </span>
                <button
                  onClick={() => handleCopy(item.s3Url, i)}
                  style={{
                    fontSize: '12px',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    border: '1px solid #333',
                    background: 'transparent',
                    color: copiedIndex === i ? '#22c55e' : '#999',
                    cursor: 'pointer',
                  }}
                >
                  {copiedIndex === i ? 'Copied!' : 'Copy URL'}
                </button>
              </div>
              {item.caption && (
                <p style={{
                  fontSize: '13px',
                  color: '#999',
                  lineHeight: 1.4,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                }}>
                  {item.caption}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
