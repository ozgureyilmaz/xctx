import { resolve } from 'node:path';
import { XctxError } from './errors.js';

export function localDataDirectory(env = process.env) {
  if (env.XCTX_ZERO_COST_ONLY !== undefined && env.XCTX_ZERO_COST_ONLY !== 'true') {
    throw new XctxError('ZERO_COST_VIOLATION', 'XCTX_ZERO_COST_ONLY must be true.');
  }
  if (env.XCTX_OEMBED_PROVIDER_ENABLED !== undefined && env.XCTX_OEMBED_PROVIDER_ENABLED !== 'false') {
    throw new XctxError('PROVIDER_POLICY_UNVERIFIED', 'The oEmbed provider cannot be enabled.');
  }
  return resolve(env.XCTX_DATA_DIR ?? 'data');
}

export function localHttpConfig(env = process.env) {
  const port = Number(env.XCTX_PORT ?? '8787');
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new XctxError('INTERNAL_ERROR', 'XCTX_PORT must be an integer from 1024 to 65535.');
  }
  const token = env.XCTX_HTTP_TOKEN;
  if (!token || !/^[a-zA-Z0-9._~-]{32,256}$/.test(token)) {
    throw new XctxError('INTERNAL_ERROR', 'Set XCTX_HTTP_TOKEN to a random bearer token of at least 32 characters.');
  }
  return { host: '127.0.0.1', port, token };
}
