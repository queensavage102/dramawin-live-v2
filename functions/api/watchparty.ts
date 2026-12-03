import { handleWatchPartyRequest } from '../../api/watchparty';

interface CloudflarePagesContext {
  request: Request;
  env: unknown;
  params: Record<string, string>;
  waitUntil: (promise: Promise<unknown>) => void;
  next: () => Promise<Response>;
}

export async function onRequest(context: CloudflarePagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const query: Record<string, string> = {};
  url.searchParams.forEach((val, key) => {
    query[key] = val;
  });

  let body: unknown = undefined;
  if (request.method === 'POST') {
    try {
      body = await request.json();
    } catch {
      body = {};
    }
  }

  let statusCode = 200;
  const headers = new Headers();
  let responsePayload: string = '{}';

  const res = {
    setHeader: (name: string, value: string) => {
      headers.set(name, value);
    },
    status: (code: number) => {
      statusCode = code;
      return res;
    },
    json: (data: unknown) => {
      responsePayload = JSON.stringify(data);
      headers.set('Content-Type', 'application/json');
    },
  };

  const req = {
    method: request.method,
    query,
    body,
  };

  try {
    await handleWatchPartyRequest(req, res, env);

    return new Response(responsePayload, {
      status: statusCode,
      headers,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Internal Watch Party server error',
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
