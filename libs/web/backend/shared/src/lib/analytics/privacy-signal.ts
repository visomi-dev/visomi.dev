import type { Request } from 'express';

export function blocksAutomaticSharing(request: Request): boolean {
  return request.get('sec-gpc') === '1' || request.get('dnt') === '1';
}
