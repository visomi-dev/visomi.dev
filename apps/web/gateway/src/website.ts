import { createReadStream, statSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

import { type NextFunction, type Request, type RequestHandler, type Response } from 'express';

import type { HttpOperation } from '@visomi-stack/web-backend-shared/lib/observability/lib/http-operations';
import { setHttpOperation } from '@visomi-stack/web-backend-shared/lib/observability/middleware/http';
import { documentPolicy } from '@visomi-stack/web-backend-shared/lib/http/document-policy';

const MANY_TRAILING_SLASHES = /\/{2,}$/g;
const WITH_FILE_EXT = /\/[^/]+\.\w+$/;
const INTERNAL_PREFIXES = new Set(['/_', '/@', '/.', '//']);
const REVALIDATED_ASSETS = new Set([
  '/.well-known/security.txt',
  '/apple-touch-icon.png',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-512.png',
  '/site.webmanifest',
]);

const isInternalPath = (path: string) => INTERNAL_PREFIXES.has(path.slice(0, 2));
const hasFileExtension = (path: string) => WITH_FILE_EXT.test(path);

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const contentTypeFor = (filePath: string) => {
  const ext = extname(filePath).toLowerCase();

  return CONTENT_TYPES[ext] ?? 'application/octet-stream';
};

const redirectTrailingSlash = (req: Request, res: Response, next: NextFunction) => {
  const pathname = req.path;

  if (pathname === '/' || isInternalPath(pathname)) {
    next();

    return;
  }

  const collapsed = pathname.replace(MANY_TRAILING_SLASHES, '/');

  if (collapsed !== pathname) {
    setHttpOperation(res, 'site.redirect');
    const status = req.method === 'GET' ? 301 : 308;

    res
      .status(status)
      .location(collapsed + req.url.slice(req.path.length))
      .end();

    return;
  }

  if (!collapsed.endsWith('/') && !hasFileExtension(collapsed)) {
    setHttpOperation(res, 'site.redirect');
    const status = req.method === 'GET' ? 301 : 308;

    res
      .status(status)
      .location(collapsed + '/' + req.url.slice(req.path.length))
      .end();

    return;
  }

  next();
};

const isPrerenderedHtml = (filePath: string) => /\.html?$/.test(filePath);

function siteDocumentOperation(path: string): HttpOperation {
  const page = path.replace(/^\/es(?=\/|$)/, '').replace(/\/$/, '');

  switch (page) {
    case '':
      return 'site.home';
    case '/journey':
      return 'site.journey';
    case '/projects':
      return 'site.projects';
    case '/resume':
      return 'site.resume';
    case '/stack':
      return 'site.stack';
    case '/privacy':
      return 'site.privacy';
    case '/contact':
      return 'site.contact';
    case '/blog':
      return 'blog.index';
    case '/blog/rss.xml':
      return 'blog.feed';
    default:
      if (/^\/blog\/page\/\d+$/.test(page)) {
        return 'blog.list';
      }

      return /^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(page) ? 'blog.article' : 'site.unmatched';
  }
}

export function staticSiteOperation(path: string, file: string): HttpOperation {
  if (path === '/sitemap.xml') {
    return 'blog.sitemap';
  }

  return isPrerenderedHtml(file) ? siteDocumentOperation(path.replace(/\/index\.html?$/, '/')) : 'site.asset';
}

export function siteOperation(request: Request): HttpOperation {
  if (request.method === 'POST') {
    const action = request.url.slice(request.path.length + 1);

    if (
      request.path === '/_actions/contact' ||
      (/^\/(?:es\/)?contact\/?$/.test(request.path) && new URLSearchParams(action).get('_action') === 'contact')
    ) {
      return 'contact.action.submit';
    }
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return 'site.unmatched';
  }

  if (request.path === '/sitemap.xml') {
    return 'blog.sitemap';
  }

  if (['/favicon.svg', '/robots.txt', '/_image'].includes(request.path)) {
    return 'site.asset';
  }

  return siteDocumentOperation(request.path);
}

const buildWeakEtag = (mtimeMs: number, size: number) => `W/"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"`;

const servePrerenderedAsset = (folder: string, req: Request, res: Response, next: NextFunction) => {
  const requestedPath = req.path === '/' ? '/index.html' : req.path;

  let resolvedPath = join(folder, requestedPath);

  if (!resolvedPath.endsWith('.html') && !hasFileExtension(resolvedPath)) {
    resolvedPath = join(resolvedPath, 'index.html');
  }

  const normalizedPath = normalize(resolvedPath);

  if (!(normalizedPath === folder || normalizedPath.startsWith(folder.endsWith('/') ? folder : folder + '/'))) {
    res.status(400).end();

    return;
  }

  let stats;

  try {
    stats = statSync(normalizedPath);
  } catch (_error) {
    next();

    return;
  }

  if (!stats.isFile()) {
    next();

    return;
  }

  const etag = buildWeakEtag(stats.mtimeMs, stats.size);
  const isHtml = isPrerenderedHtml(normalizedPath);

  setHttpOperation(res, staticSiteOperation(req.path, normalizedPath));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
  res.setHeader('ETag', etag);
  res.setHeader('Content-Length', stats.size.toString());
  res.setHeader('Content-Type', contentTypeFor(normalizedPath));

  if (isHtml) {
    res.setHeader('Content-Security-Policy', documentPolicy(readFileSync(normalizedPath, 'utf8')));
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  } else if (REVALIDATED_ASSETS.has(requestedPath)) {
    res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }

  if (req.headers['if-none-match'] === etag) {
    res.status(304).end();

    return;
  }

  if (req.method === 'HEAD') {
    res.status(200).end();

    return;
  }

  createReadStream(normalizedPath).pipe(res);
};

export function websiteAssets(folder: string): RequestHandler {
  return (request, response, next) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      next();

      return;
    }

    servePrerenderedAsset(folder, request, response, next);
  };
}

export { redirectTrailingSlash };
