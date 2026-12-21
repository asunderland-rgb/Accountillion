/* Entry point when the site runs as a Cloudflare Worker (the dashboard's Workers setup).
   Files in public/ are served directly; this code only handles /api/judge.
   The same judge also works as a Cloudflare Pages Function from functions/api/judge.js. */
import { onRequestPost, onRequest } from './functions/api/judge.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/judge') {
      return request.method === 'POST' ? onRequestPost({ request, env, ctx }) : onRequest();
    }
    return env.ASSETS.fetch(request);
  }
};
