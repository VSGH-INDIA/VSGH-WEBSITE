export function GET() {
  return new Response("Legacy preview retired. Use the authenticated CMS.", {
    status: 410,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
