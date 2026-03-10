import { describe, it, expect } from 'vitest';
import { extractUsername, isValidInstagramUrl } from '../utils/instagram.js';

describe('extractUsername', () => {
  it('extracts username from standard profile URL', () => {
    expect(extractUsername('https://www.instagram.com/natgeo/')).toBe('natgeo');
  });

  it('extracts username without trailing slash', () => {
    expect(extractUsername('https://www.instagram.com/natgeo')).toBe('natgeo');
  });

  it('extracts username from URL without www', () => {
    expect(extractUsername('https://instagram.com/natgeo')).toBe('natgeo');
  });

  it('extracts username from mobile URL', () => {
    expect(extractUsername('https://m.instagram.com/natgeo/')).toBe('natgeo');
  });

  it('extracts username with dots and underscores', () => {
    expect(extractUsername('https://www.instagram.com/user.name_123/')).toBe('user.name_123');
  });

  it('returns null for non-Instagram URL', () => {
    expect(extractUsername('https://twitter.com/user')).toBeNull();
  });

  it('returns null for Instagram post URL', () => {
    expect(extractUsername('https://www.instagram.com/p/ABC123/')).toBeNull();
  });

  it('returns null for Instagram reel URL', () => {
    expect(extractUsername('https://www.instagram.com/reel/ABC123/')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(extractUsername('')).toBeNull();
  });

  it('returns null for invalid URL', () => {
    expect(extractUsername('not-a-url')).toBeNull();
  });
});

describe('isValidInstagramUrl', () => {
  it('returns true for valid profile URL', () => {
    expect(isValidInstagramUrl('https://www.instagram.com/natgeo/')).toBe(true);
  });

  it('returns false for post URL', () => {
    expect(isValidInstagramUrl('https://www.instagram.com/p/ABC123/')).toBe(false);
  });

  it('returns false for non-Instagram URL', () => {
    expect(isValidInstagramUrl('https://twitter.com/user')).toBe(false);
  });
});
