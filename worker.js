/* Entry point when the site runs as a Cloudflare Worker (the dashboard's Workers setup).
   Files in public/ are served directly; this code handles /api/judge, the play counter
   (/api/event), player feedback (/api/feedback) and the owner's stats page (/stats).
   The same judge also works as a Cloudflare Pages Function from functions/api/judge.js. */
import { onRequestPost, onRequest } from './functions/api/judge.js';
import { handleEvent, handleFeedback, handleStatsPage } from './stats.js';
export { Stats } from './stats.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/judge') {
      return request.method === 'POST' ? onRequestPost({ request, env, ctx }) : onRequest();
    }
    if (url.pathname === '/api/event') return handleEvent(request, env);
    if (url.pathname === '/api/feedback') return handleFeedback(request, env);
    if (url.pathname === '/stats') return handleStatsPage(request, env);
    return env.ASSETS.fetch(request);
  }
};
