// Ensure import.meta.env is safely defined on Vercel Serverless
if (typeof import.meta !== 'undefined' && !(import.meta as any).env) {
  (import.meta as any).env = typeof process !== 'undefined' && process.env ? process.env : {};
}

import { validateYouTubeVideoIdsViaApi } from './_dramaFeedCore.js';

interface ServerlessReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ServerlessRes;
  json: (body: unknown) => void;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method && req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.setHeader('Cache-Control', 'no-store');

  try {
    let rawIds: string[] = [];
    if (req.method === 'POST' && req.body && typeof req.body === 'object') {
      const bodyIds = (req.body as { ids?: unknown }).ids;
      if (Array.isArray(bodyIds)) {
        rawIds = bodyIds.filter((id): id is string => typeof id === 'string');
      }
    } else if (req.query?.ids) {
      const qVal = Array.isArray(req.query.ids) ? req.query.ids.join(',') : req.query.ids;
      rawIds = qVal.split(',').map((s) => s.trim());
    }

    const result = await validateYouTubeVideoIdsViaApi(rawIds);
    res.status(200).json(result);
  } catch (err) {
    res.status(200).json({
      validIds: [],
      invalidIds: [],
      checked: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
