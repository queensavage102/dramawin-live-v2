// Ensure import.meta.env is safely defined on Vercel Serverless
if (typeof import.meta !== 'undefined' && !(import.meta as any).env) {
  (import.meta as any).env = typeof process !== 'undefined' && process.env ? process.env : {};
}

import { fetchOfficialDramaFeed, OFFICIAL_DRAMA_CHANNELS } from './_dramaFeedCore.js';

interface ServerlessReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ServerlessRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ServerlessRes;
  json: (body: unknown) => void;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');

  try {
    const rawLimit = Array.isArray(req.query?.limit) ? req.query?.limit[0] : req.query?.limit;
    const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : 15;
    const limitPerChannel = Number.isFinite(parsedLimit)
      ? Math.max(3, Math.min(15, parsedLimit))
      : 15;

    const payload = await fetchOfficialDramaFeed(limitPerChannel);
    res.status(200).json(payload);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    res.status(200).json({
      items: [],
      series: [],
      channels: OFFICIAL_DRAMA_CHANNELS,
      fetchedAt: new Date().toISOString(),
      fromFallback: false,
      error: errorMsg,
    });
  }
}
