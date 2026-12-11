import { blogPosts } from '@visomi-stack/backend-shared/lib/database/schema-blog';
import type { Database } from '@visomi-stack/backend-shared/lib/database/database';

export async function seedBlog(database: Database): Promise<void> {
  const posts: (typeof blogPosts.$inferInsert)[] = [];
  const bodyHtml = '<p>Synthetic <strong>article body</strong>.</p>';

  for (const locale of ['en', 'es'] as const) {
    for (let index = 1; index <= 11; index++) {
      posts.push({
        locale,
        slug: locale === 'en' ? `synthetic-post-${index}` : `articulo-sintetico-${index}`,
        title: locale === 'en' ? `Synthetic post ${index} & examples` : `Artículo sintético ${index}`,
        summary:
          locale === 'en'
            ? 'A synthetic article used to verify how the portfolio displays published posts, article summaries, translated content, and feed metadata.'
            : 'Artículo sintético para verificar cómo el portafolio muestra las publicaciones, sus resúmenes, el contenido traducido y los metadatos del canal RSS.',
        bodyHtml,
        translationKey: `synthetic-${index}`,
        status: 'published',
        publishedAt: new Date(Date.UTC(2024, 0, index)),
        updatedAt: new Date(Date.UTC(2024, 1, index)),
      });
    }
    for (const status of ['draft', 'published'] as const) {
      const slug = status === 'draft' ? 'synthetic-draft' : 'synthetic-future';

      posts.push({
        locale,
        slug,
        title: slug,
        translationKey: slug,
        summary: 'Synthetic unpublished summary.',
        bodyHtml,
        status,
        publishedAt: status === 'draft' ? null : new Date('9999-01-01T00:00:00Z'),
      });
    }
  }

  posts.push({
    ...posts[10],
    title: 'Synthetic English-only post',
    slug: 'synthetic-english-only',
    translationKey: 'synthetic-english-only',
    publishedAt: new Date('2023-12-31T00:00:00Z'),
  });

  await database.insert(blogPosts).values(posts);
}
