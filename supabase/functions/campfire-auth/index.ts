// Preserve the legacy endpoint while the Vercel issuer verifies all credentials.
Deno.serve(async (request: Request) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-campfire-session',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'private, no-store',
  };
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'POST') return Response.json({ error: 'Phương thức không hợp lệ.' }, { headers, status: 405 });

  const authUrl = Deno.env.get('CAMPFIRE_AUTH_URL');
  if (!authUrl) return Response.json({ error: 'Vui lòng đăng nhập từ trang web.' }, { headers, status: 503 });
  try {
    const { sessionToken, ...action } = await request.json();
    const response = await fetch(authUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-campfire-session': request.headers.get('x-campfire-session') ?? (typeof sessionToken === 'string' ? sessionToken : ''),
      },
      body: JSON.stringify({ ...action, action: action.action ?? 'login' }),
      signal: AbortSignal.timeout(10_000),
    });
    return new Response(response.body, { status: response.status, headers: { ...headers, 'Content-Type': 'application/json' } });
  } catch {
    return Response.json({ error: 'Dịch vụ đăng nhập chưa sẵn sàng.' }, { headers, status: 503 });
  }
});
