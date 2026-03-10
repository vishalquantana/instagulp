import { useState } from 'react';

interface UrlInputProps {
  onSubmit: (url: string) => void;
  disabled: boolean;
}

export function UrlInput({ onSubmit, disabled }: UrlInputProps) {
  const [url, setUrl] = useState('');

  const isValid = /^https?:\/\/(www\.|m\.)?instagram\.com\/[a-zA-Z0-9_.]+\/?$/.test(url.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isValid && !disabled) {
      onSubmit(url.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '12px', marginBottom: '2rem' }}>
      <input
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://www.instagram.com/username/"
        disabled={disabled}
        style={{
          flex: 1,
          padding: '12px 16px',
          fontSize: '16px',
          borderRadius: '8px',
          border: '1px solid #333',
          background: '#1a1a1a',
          color: '#e5e5e5',
          outline: 'none',
        }}
      />
      <button
        type="submit"
        disabled={!isValid || disabled}
        style={{
          padding: '12px 24px',
          fontSize: '16px',
          borderRadius: '8px',
          border: 'none',
          background: isValid && !disabled ? '#3b82f6' : '#333',
          color: isValid && !disabled ? '#fff' : '#666',
          cursor: isValid && !disabled ? 'pointer' : 'not-allowed',
          fontWeight: 600,
        }}
      >
        Scrape
      </button>
    </form>
  );
}
