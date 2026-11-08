Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  return new Response(
    JSON.stringify({
      error: 'Email lookup by Faktura ID is disabled for privacy.',
      code: 'lookup_disabled',
    }),
    { status: 410, headers: { 'Content-Type': 'application/json' } },
  );
});
