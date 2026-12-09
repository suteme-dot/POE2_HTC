import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SITE } from '../siteConfig.ts';

// The page head of this fork names this site and no other. The original app's tags pointed every link
// preview, the canonical URL and the sitemap at its own address; copied unchanged, they would send search
// engines and shared links to that other site. Until this site has an address of its own the head
// carries no absolute URL at all (README.ja.md says how to add them).

const html = readFileSync('index.html', 'utf8');

function meta(key: string): string {
  const m = new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html);
  expect(m, `index.html has no <meta ${key}>`).not.toBeNull();
  return m![1]!;
}

describe('the page head names this site', () => {
  it('points at no other site', () => {
    expect(html).not.toMatch(/poe2htc\.com/);
    expect(readFileSync('public/robots.txt', 'utf8')).not.toMatch(/poe2htc\.com/);
    expect(html).not.toMatch(/<link rel="canonical"/);
  });

  it('carries the site name from siteConfig in the title and every preview tag', () => {
    expect(html).toContain(`<title>${SITE.name}`);
    for (const key of ['og:title', 'og:site_name', 'twitter:title']) expect(meta(key)).toBe(SITE.name);
  });

  // No image yet, so no large card: `summary_large_image` without an image reads as a broken card.
  it('asks for the small card while there is no image', () => {
    expect(html).not.toMatch(/og:image/);
    expect(meta('twitter:card')).toBe('summary');
  });
});
