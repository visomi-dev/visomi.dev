import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { loadSite, resolveSiteHandler } from './site-module';

describe('compiled Astro boundary', () => {
  it('accepts the named middleware export without invoking it', () => {
    const handler = vi.fn();

    expect(resolveSiteHandler({ handler })).toBe(handler);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each([null, false, {}, { handler: 1 }])('rejects invalid middleware exports', (namespace) => {
    expect(() => resolveSiteHandler(namespace)).toThrow('site_module_invalid');
  });

  it.each([
    'https://example.invalid/server/entry.mjs',
    'file:///synthetic/site/src/index.ts',
    'file:///synthetic/site/server/entry.mjs?other=1',
    'file:///synthetic/site/server/entry.mjs#other',
  ])('rejects remote, source and modified entry points before importing', async (entry) => {
    await expect(loadSite(new URL(entry))).rejects.toThrow('site_entry_invalid');
  });

  it('adds a runtime allowed domain only for a configured loopback HTTP origin', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'gateway-site-'));
    const server = join(directory, 'server');
    const entry = pathToFileURL(join(server, 'entry.mjs'));
    const request = {} as Request;
    const response = {} as Response;
    const next = vi.fn();
    const locals = { database: null };

    try {
      await mkdir(server);

      await writeFile(entry, 'export const handler = (...args) => args.slice(3);');

      const loopback = await loadSite(entry, new URL('http://127.0.0.1:3456'));
      const publicHttps = await loadSite(entry, new URL('https://visomi.dev'));
      const nonLoopback = await loadSite(entry, new URL('http://example.test:3456'));

      expect(loopback.handler(request, response, next, locals)).toEqual([
        locals,
        [{ hostname: '127.0.0.1', protocol: 'http', port: '3456' }],
      ]);
      expect(publicHttps.handler(request, response, next, locals)).toEqual([locals]);
      expect(nonLoopback.handler(request, response, next, locals)).toEqual([locals]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
