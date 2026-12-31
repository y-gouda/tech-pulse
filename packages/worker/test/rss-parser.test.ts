import { expect, it } from 'vitest';
import { parseRssFeed } from '../src/lib/rss-parser';

it('parses RSS 2.0 items', () => {
  const [article] = parseRssFeed(`<rss><channel><item>
    <title>Title</title><link>https://example.com/1</link>
    <description><![CDATA[<p>Hello <b>world</b></p><script>alert(1)</script>]]></description>
    <pubDate>Thu, 31 Dec 2026 00:00:00 GMT</pubDate>
  </item></channel></rss>`);
  expect(article).toMatchObject({
    title: 'Title',
    url: 'https://example.com/1',
    summary: 'Hello world',
    publishedAt: '2026-12-31T00:00:00.000Z',
  });
});

it('parses Atom entries and picks the alternate link', () => {
  const [article] = parseRssFeed(`<feed><entry><title>Atom</title>
    <link rel="self" href="https://example.com/self"/><link rel="alternate" href="https://example.com/2"/>
    <updated>2026-12-31T00:00:00Z</updated></entry></feed>`);
  expect(article).toMatchObject({ title: 'Atom', url: 'https://example.com/2' });
});

it('parses RDF (RSS 1.0) items', () => {
  const [article] = parseRssFeed(`<rdf:RDF><item><title>RDF</title><link>https://example.com/3</link>
    <dc:date>2026-12-31T09:00:00+09:00</dc:date></item></rdf:RDF>`);
  expect(article).toMatchObject({ url: 'https://example.com/3', publishedAt: '2026-12-31T00:00:00.000Z' });
});

it('drops javascript: URLs', () => {
  const [article] = parseRssFeed('<rss><channel><item><title>x</title><link>javascript:alert(1)</link></item></channel></rss>');
  expect(article.url).toBe('');
});

it('returns no articles for an HTML page', () => {
  expect(parseRssFeed('<!doctype html><html><body>Maintenance</body></html>')).toEqual([]);
});
