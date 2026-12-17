import { describe, expect, it, vi } from 'vitest';

import {
  featureForOperation,
  isHttpOperation,
  isJobOperation,
  isPublicPageOperation,
  isRealtimeOperation,
} from './http-operations';
import {
  environment,
  errorCode,
  isolate,
  jobContext,
  outcome,
  operationErrorCategory,
  runtimeEvent,
  service,
  statusCode,
  version,
} from './policy';

describe('operational capture policy', () => {
  it.each(['development', 'test', 'production'])('accepts the controlled environment %s', (value) => {
    expect(environment(value)).toBe(value);
  });

  it.each(['web-api', 'web-gateway', 'web-app', 'worker', 'realtime'])('accepts the controlled service %s', (value) => {
    expect(service(value)).toBe(value);
  });

  it('normalizes uncontrolled values without copying them into telemetry', () => {
    for (const value of [undefined, null, {}, 42, 'SYNTHETIC_PRIVATE_MARKER']) {
      expect(environment(value)).toBe('unknown');
      expect(service(value)).toBe('web-api');
      expect(version(value)).toBe('unknown');
      expect(runtimeEvent(value)).toBe('runtime.failed');
      expect(errorCode(value)).toBe('none');
      expect(outcome(value)).toBe('server_error');
      expect(statusCode(value)).toBeUndefined();
      expect(jobContext(value)).toBeUndefined();
    }
  });

  it.each(['0.0.1', '12345.12345.12345'])('accepts a bounded numeric version %s', (value) => {
    expect(version(value)).toBe(value);
  });

  it.each(['1.2', '1.2.3-beta', '123456.0.0', '1.2.3\n'])('rejects an uncontrolled version %s', (value) => {
    expect(version(value)).toBe('unknown');
  });

  it('retains the allowed events, codes and outcomes', () => {
    for (const value of ['runtime.started', 'runtime.stopped', 'runtime.failed']) {
      expect(runtimeEvent(value)).toBe(value);
    }
    for (const value of ['none', 'startup_failed', 'shutdown_failed', 'shutdown_timeout']) {
      expect(errorCode(value)).toBe(value);
    }
    for (const value of ['success', 'client_error', 'server_error', 'aborted', 'job_failed']) {
      expect(outcome(value)).toBe(value);
    }
  });

  it.each([100, 200, 599])('accepts HTTP status %s', (value) => {
    expect(statusCode(value)).toBe(value);
  });

  it.each([99, 600, 200.5, NaN, Infinity, '200'])('rejects invalid HTTP status %s', (value) => {
    expect(statusCode(value)).toBeUndefined();
  });

  const carrier = {
    version: 1,
    requestId: '12345678-1234-4234-8234-123456789abc',
    traceId: '1'.repeat(32),
    spanId: '2'.repeat(16),
  };

  it('returns an immutable technical projection of a valid job carrier', () => {
    const input = { ...carrier, payload: 'SYNTHETIC_PRIVATE_MARKER', baggage: 'SYNTHETIC_PRIVATE_MARKER' };
    const result = jobContext(input);

    expect(result).toEqual(carrier);
    expect(result).not.toBe(input);
    expect(Object.isFrozen(result)).toBe(true);
  });

  it.each([
    { version: '1' },
    { requestId: '12345678-1234-1234-8234-123456789abc' },
    { requestId: '12345678-1234-4234-7234-123456789abc' },
    { traceId: '0'.repeat(32) },
    { traceId: 'F'.repeat(32) },
    { traceId: '1'.repeat(31) },
    { spanId: '0'.repeat(16) },
    { spanId: 'F'.repeat(16) },
    { spanId: '2'.repeat(17) },
  ])('rejects an invalid carrier field %j', (invalid) => {
    expect(jobContext({ ...carrier, ...invalid })).toBeUndefined();
  });

  it('executes telemetry work once and contains synchronous failures', () => {
    const work = vi.fn(() => {
      throw new Error('SYNTHETIC_PRIVATE_MARKER');
    });

    expect(() => isolate(work)).not.toThrow();
    expect(work).toHaveBeenCalledOnce();
  });
});

describe('operation error categories', () => {
  it.each([
    ['success', 200, 'none'],
    ['aborted', undefined, 'cancelled'],
    ['job_failed', undefined, 'internal'],
    ['server_error', 503, 'unavailable'],
    ['client_error', 400, 'invalid_request'],
    ['client_error', 413, 'invalid_request'],
    ['client_error', 422, 'invalid_request'],
    ['client_error', 401, 'unauthenticated'],
    ['client_error', 403, 'forbidden'],
    ['client_error', 404, 'not_found'],
    ['client_error', 409, 'conflict'],
    ['client_error', 429, 'rate_limited'],
    ['client_error', 405, 'rejected'],
  ] as const)('classifies %s and %s as %s', (outcome, status, expected) => {
    expect(operationErrorCategory(outcome, status)).toBe(expected);
  });
});

describe('reviewed operations', () => {
  it('recognizes only reviewed page, render, and unmatched operations as public pages', () => {
    for (const operation of [
      'app.contact.render',
      'app.contacts.render',
      'app.observability.render',
      'app.visits.render',
      'app.unmatched',
      'auth.owner.render',
      'blog.article',
      'blog.feed',
      'blog.index',
      'blog.list',
      'blog.sitemap',
      'site.contact',
      'site.error_page',
      'site.home',
      'site.journey',
      'site.privacy',
      'site.projects',
      'site.resume',
      'site.stack',
      'site.unmatched',
    ]) {
      expect(isPublicPageOperation(operation), operation).toBe(true);
    }

    for (const operation of [
      'api.unmatched',
      'app.asset',
      'app.unknown.render',
      'auth.owner.check',
      'blog.unknown',
      'contact.action.submit',
      'contact.detail',
      'observability.snapshot',
      'realtime.health',
      'site.asset',
      'site.redirect',
      'site.unknown',
      'social_images.run.read',
    ]) {
      expect(isPublicPageOperation(operation), operation).toBe(false);
    }
  });

  it('requires exact membership and restricts labels to their span kind', () => {
    expect(isHttpOperation('contact.submit')).toBe(true);
    expect(isHttpOperation('social_images.page.generate')).toBe(false);
    expect(isRealtimeOperation('realtime.session.check')).toBe(true);
    expect(isRealtimeOperation('realtime.health')).toBe(false);
    expect(isJobOperation('social_images.page.generate')).toBe(true);
    expect(featureForOperation('social_images.page.generate')).toBe('social_images');

    for (const value of ['contact.sensitive-slug', 'auth.password.signin?token=private', 'toString', {}, undefined]) {
      expect(featureForOperation(value)).toBeUndefined();
    }
  });
});
