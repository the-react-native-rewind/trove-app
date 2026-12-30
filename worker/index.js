const INDEXABLE_HOSTS = new Set(['app.troving.app']);

function withHostHeaders(request, response) {
  const host = new URL(request.url).hostname;
  if (INDEXABLE_HOSTS.has(host)) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function isWellKnownPath(pathname) {
  return pathname === '/.well-known' || pathname.startsWith('/.well-known/');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const assetResponse = await env.ASSETS.fetch(request);

    // SPA fallback would otherwise turn a missing well-known file into index.html.
    // Real files under /.well-known/ still win because they match a static asset.
    if (isWellKnownPath(url.pathname)) {
      const contentType = assetResponse.headers.get('content-type') || '';
      if (assetResponse.ok && contentType.includes('text/html')) {
        return withHostHeaders(
          request,
          new Response('Not found', {
            status: 404,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
          }),
        );
      }
    }

    return withHostHeaders(request, assetResponse);
  },
};
