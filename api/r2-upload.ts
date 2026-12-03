import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { filename, contentType, folder } = req.body || {};
    if (!filename) {
      return res.status(400).json({ error: 'Filename is required' });
    }

    const accountId = process.env.R2_ACCOUNT_ID || '';
    const accessKeyId = process.env.R2_ACCESS_KEY_ID || '';
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || '';
    const bucketName = process.env.R2_BUCKET_NAME || 'dramawin';
    const rawPublicUrl = process.env.R2_PUBLIC_URL || 'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev';
    const publicUrlBase = rawPublicUrl.replace(/\/+$/, '');

    const sanitizedFilename = filename
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, '_');
    const folderPrefix = folder === 'video' ? 'videos/' : folder === 'image' ? 'images/' : '';
    const key = `${folderPrefix}${Date.now()}-${sanitizedFilename}`;

    if (!accountId || !accessKeyId || !secretAccessKey) {
      return res.status(200).json({
        uploadUrl: '',
        publicUrl: `${publicUrlBase}/${key}`,
        key,
        warning: 'R2 credentials not configured. Using direct public URL fallback.',
      });
    }

    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      ContentType: contentType || 'application/octet-stream',
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 900 });
    const publicUrl = `${publicUrlBase}/${key}`;

    return res.status(200).json({
      uploadUrl,
      publicUrl,
      key,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return res.status(500).json({ error: `Failed to generate R2 presigned URL: ${errMsg}` });
  }
}
