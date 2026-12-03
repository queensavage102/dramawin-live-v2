import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  fetchOfficialDramaFeed,
  OFFICIAL_DRAMA_CHANNELS,
  validateYouTubeVideoIdsViaApi,
} from './api/_dramaFeedCore';
import watchPartyHandler from './api/watchparty';
import r2UploadHandler from './api/r2-upload';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'dramawin-server' });
  });

  app.all('/api/watchparty', async (req, res) => {
    await watchPartyHandler(
      {
        method: req.method,
        query: req.query as Record<string, string | string[] | undefined>,
        body: req.body,
      },
      res
    );
  });

  app.all('/api/r2-upload', async (req, res) => {
    await r2UploadHandler(
      {
        method: req.method,
        body: req.body,
      },
      res
    );
  });

  app.get('/api/drama-feed', async (req, res) => {
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    try {
      const rawLimit = typeof req.query.limit === 'string' ? req.query.limit : '';
      const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : 15;
      const limitPerChannel = Number.isFinite(parsedLimit)
        ? Math.max(3, Math.min(15, parsedLimit))
        : 15;
      const payload = await fetchOfficialDramaFeed(limitPerChannel);
      res.status(200).json(payload);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      res.status(200).json({
        items: [],
        series: [],
        channels: OFFICIAL_DRAMA_CHANNELS,
        fetchedAt: new Date().toISOString(),
        fromFallback: false,
        error: errMsg,
      });
    }
  });
  app.all('/api/validate-youtube-ids', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      let rawIds: string[] = [];
      if (req.method === 'POST' && req.body && typeof req.body === 'object') {
        const bodyIds = (req.body as { ids?: unknown }).ids;
        if (Array.isArray(bodyIds)) {
          rawIds = bodyIds.filter((id): id is string => typeof id === 'string');
        }
      } else if (typeof req.query.ids === 'string') {
        rawIds = req.query.ids.split(',').map((s) => s.trim());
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
  });

  app.get('/api/youtube-thumbnail', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || !/^https?:\/\/([^/]*\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(rawUrl)) {
      res.status(400).json({ error: 'Valid YouTube URL required.' });
      return;
    }
    try {
      const oembedResp = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`,
        {
          signal: AbortSignal.timeout(5000),
          headers: { Accept: 'application/json' },
        }
      );
      if (!oembedResp.ok) {
        res.status(404).json({ error: 'YouTube metadata not found.' });
        return;
      }
      const data = (await oembedResp.json()) as {
        thumbnail_url?: string;
        title?: string;
      };
      const rawThumb = (data.thumbnail_url || '').trim();
      const idMatch = rawThumb.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
      const videoId = idMatch?.[1] || null;
      const posterUrl = videoId
        ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`
        : rawThumb || null;
      const fallbackUrl = videoId
        ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
        : rawThumb || null;
      res.json({ videoId, posterUrl, fallbackUrl, title: data.title || '' });
    } catch {
      res.status(502).json({ error: 'Failed to resolve YouTube thumbnail.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`DramaWin server running at http://${HOST}:${PORT}`);
  });
}

void startServer();
