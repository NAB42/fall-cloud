import { randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from './config.js';

let client;

function getClient() {
  const current = config();
  if (!current.filesBucket) throw new Error('S3_FILES_BUCKET is not configured');
  client ||= new S3Client({ region: current.awsRegion });
  return { client, current };
}

export async function createUploadUrl({ projectId, originalName, contentType }) {
  const { client, current } = getClient();
  const objectKey = `projects/${projectId}/${randomUUID()}/${originalName.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
  const command = new PutObjectCommand({
    Bucket: current.filesBucket,
    Key: objectKey,
    ContentType: contentType || 'application/octet-stream'
  });
  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: current.presignedUrlSeconds
  });
  return { objectKey, uploadUrl, expiresIn: current.presignedUrlSeconds };
}
