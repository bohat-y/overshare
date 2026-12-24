/** The only server code: tells a visitor the city and country Cloudflare sees for their own request. Nothing is stored. */
interface Located extends Request { cf?: { city?: string; country?: string } }

export default {
  fetch(request: Located): Response {
    if (new URL(request.url).pathname !== '/api/where') return new Response('Not found', { status: 404 });
    const { city = null, country = null } = request.cf ?? {};
    return Response.json({ city, country }, { headers: { 'cache-control': 'no-store' } });
  },
};
