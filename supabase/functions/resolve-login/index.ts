Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  return new Response(
    JSON.stringify({
      error: 'Login by phone is disabled. Use the email address associated with the account.',
      code: 'email_required',
    }),
    { status: 410, headers: { 'Content-Type': 'application/json' } },
  );
});
