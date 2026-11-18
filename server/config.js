function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function config() {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT) || 8080,
    publicOrigin: process.env.PUBLIC_ORIGIN || 'http://localhost:8080',
    corsOrigin: process.env.CORS_ORIGIN || process.env.PUBLIC_ORIGIN || 'http://localhost:8080',
    databaseUrl: process.env.DATABASE_URL || '',
    databaseSsl: process.env.DATABASE_SSL === 'true',
    cognitoIssuer: process.env.COGNITO_ISSUER || '',
    cognitoAudience: process.env.COGNITO_AUDIENCE || '',
    awsRegion: process.env.AWS_REGION || 'us-east-1',
    filesBucket: process.env.S3_FILES_BUCKET || '',
    presignedUrlSeconds: Number(process.env.S3_PRESIGNED_URL_SECONDS) || 900
  };
}

export function requireProductionConfig() {
  const current = config();
  if (current.nodeEnv === 'production') {
    required('DATABASE_URL');
    required('COGNITO_ISSUER');
    required('COGNITO_AUDIENCE');
    required('S3_FILES_BUCKET');
  }
  return current;
}
