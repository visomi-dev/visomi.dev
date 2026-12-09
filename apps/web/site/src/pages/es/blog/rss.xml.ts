import type { APIRoute } from 'astro';

import { blogFeed } from '../../../blog/blog-feed';

export const prerender = false;
export const GET: APIRoute = (context) => blogFeed(context, 'es');
