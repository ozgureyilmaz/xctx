import { XctxError } from './errors.js';

const hosts = new Set(['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com']);

export const postIdPattern = /^[1-9][0-9]{0,19}$/;
export const usernamePattern = /^[a-zA-Z0-9_]{1,15}$/;

export function parsePostUrl(raw: string) {
  if (raw.length > 2048 || /[\s\p{Cc}\p{Cf}\\]/u.test(raw)) {
    throw new XctxError('INVALID_URL', 'Enter a valid X post URL.');
  }

  const match = /^(https?):\/\/([^/?#]+)(\/[^?#]*)?(?:\?[^#]*)?(?:#.*)?$/iu.exec(raw);
  if (!match || !/^[a-z0-9.-]+$/iu.test(match[2])) {
    throw new XctxError('INVALID_URL', 'Use an HTTP(S) URL without credentials or a port.');
  }

  if (!hosts.has(match[2].toLowerCase())) {
    throw new XctxError('UNSUPPORTED_HOST', 'Only X and Twitter post URLs are supported.');
  }

  const path = /^\/(i\/web|[a-zA-Z0-9_]{1,15})\/status\/([^/]+)(?:\/(?:photo|video)\/[1-9][0-9]*)?\/?$/u.exec(match[3] ?? '');
  if (!path) {
    throw new XctxError('INVALID_URL', 'The URL must identify a single X post.');
  }

  const [, account, id] = path;
  if (!postIdPattern.test(id)) {
    throw new XctxError('INVALID_POST_ID', 'The post ID must be a positive decimal string.');
  }

  const username = account === 'i/web' || account === 'i' ? undefined : account;
  return {
    id,
    canonicalUrl: `https://x.com/${username?.toLowerCase() ?? 'i/web'}/status/${id}`,
    originalUrl: `${match[1].toLowerCase()}://${match[2].toLowerCase()}${match[3]}`,
    ...(username && { username }),
  };
}
