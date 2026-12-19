import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { OMOPHub } from '../src/client.js';
import { __version__ } from '../src/version.js';

describe('__version__', () => {
  test('matches the published package and default User-Agent', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(__version__).toBe(manifest.version);
    expect(new OMOPHub('oh_test').userAgent).toBe(`OMOPHub-SDK-Node/${manifest.version}`);
  });

  test('is a semver-like string', () => {
    expect(__version__).toMatch(/^\d+\.\d+\.\d+/);
  });
});
