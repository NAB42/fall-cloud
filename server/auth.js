import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from './config.js';

let jwks;

function authConfiguration() {
  const current = config();
  if (!current.cognitoIssuer || !current.cognitoAudience) {
    throw new Error('Cognito authentication is not configured');
  }
  jwks ||= createRemoteJWKSet(new URL(`${current.cognitoIssuer}/.well-known/jwks.json`));
  return current;
}

export async function requireUser(request, response, next) {
  try {
    const header = request.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return response.status(401).json({ error: 'Authentication required' });

    const current = authConfiguration();
    const verified = await jwtVerify(token, jwks, {
      issuer: current.cognitoIssuer,
      audience: current.cognitoAudience
    });
    request.user = {
      subject: verified.payload.sub,
      email: verified.payload.email || '',
      name: verified.payload.name || verified.payload.email || 'Team member'
    };
    return next();
  } catch (error) {
    return response.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}
