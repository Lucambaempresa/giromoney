const headers = { 'Content-Type': 'application/json' };

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  return new Response(
    JSON.stringify({ ok: false, error: 'Payment provider verification is not configured.' }),
    { status: 503, headers },
  );
});
