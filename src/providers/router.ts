import { XctxError } from '../errors.js';
import type { NormalizedPost } from '../posts.js';
import type { ContextRepository } from '../repository.js';
import { parsePostUrl } from '../url.js';

type PostAddress = ReturnType<typeof parsePostUrl>;

interface PostProvider {
  readonly name: string;
  getPost(address: PostAddress): Promise<NormalizedPost | undefined>;
}

export const providerStatus = [
  {
    name: 'manual',
    enabled: true,
    available: true,
    capabilities: ['imported_post_lookup'],
    failures: ['missing_import', 'invalid_local_record'],
    costModel: 'offline',
    verificationStatus: 'user_provided',
  },
  {
    name: 'oembed',
    enabled: false,
    available: false,
    capabilities: [],
    failures: ['policy_unverified'],
    costModel: 'unused',
    verificationStatus: 'policy_unverified',
  },
];

export function createPostResolver(repository: ContextRepository) {
  const providers: PostProvider[] = [
    { name: 'manual', getPost: (address) => repository.getPost(address.id) },
  ];

  return async (url: string) => {
    const address = parsePostUrl(url);
    for (const provider of providers) {
      const post = await provider.getPost(address);
      if (post) return post;
    }
    throw new XctxError(
      'MANUAL_CONTENT_REQUIRED',
      'No imported post matches this URL.',
      `If the post is public and your host has web search, search for ${address.canonicalUrl} using only that URL or post ID. Cite a source that links to this exact post and quotes its text, or the exact X post page itself. Label excerpts as partial. If the text cannot be sourced, ask for copied text or a screenshot.`,
    );
  };
}
