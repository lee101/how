'use strict';
// Internal linking helpers: related posts, breadcrumbs, reading time, auto table of contents.

const STOP = new Set('a an and are as at be by for from how in is it of on or the to vs what why with your you'.split(' '));
const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
const tagNames = (p) => (p.tags ? p.tags.toArray() : []).map((t) => String(t.name).toLowerCase());
const plain = (html) => String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');

function related(post, all, n) {
  const tags = new Set(tagNames(post));
  const tw = new Set(words(post.title));
  const scored = all.filter((p) => p._id !== post._id && p.published !== false).map((p) => {
    let s = 0;
    for (const t of tagNames(p)) if (tags.has(t)) s += 3;
    for (const w of words(p.title)) if (tw.has(w)) s += 1;
    return { p, s };
  });
  scored.sort((a, b) => b.s - a.s || b.p.date - a.p.date);
  return scored.slice(0, n).map((x) => x.p);
}

hexo.extend.helper.register('hownz_related', function (post, n) {
  return related(post, this.site.posts.toArray(), n || 4);
});

hexo.extend.helper.register('hownz_reading_time', function (post) {
  const count = plain(post.content).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(count / 220));
});

// Primary tag for breadcrumbs: the post's tag with the most posts (most useful hub page).
function primaryTag(post) {
  const tags = post.tags ? post.tags.toArray() : [];
  if (!tags.length) return null;
  return tags.slice().sort((a, b) => b.length - a.length)[0];
}
hexo.extend.helper.register('hownz_primary_tag', primaryTag);

// Auto TOC for long posts without an explicit <!-- toc --> marker.
hexo.extend.helper.register('hownz_auto_toc', function (content) {
  if (/<!--\s*toc\s*-->/i.test(content)) return content;
  const heads = [...content.matchAll(/<h2 id="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)];
  if (heads.length < 4) return content;
  const items = heads.map(([, id, inner]) => `<li><a href="#${id}">${plain(inner).replace(/\s+/g, ' ').trim()}</a></li>`).join('');
  const numbered = heads.some(([, , inner]) => /^\s*\d+[.)]/.test(plain(inner)));
  const toc = `<details class="hownz-toc" open><summary>On this page</summary><ol${numbered ? ' class="hownz-toc-plain"' : ''}>${items}</ol></details>`;
  const i = content.search(/<h2 id=/);
  return content.slice(0, i) + toc + content.slice(i);
});

module.exports = { related, primaryTag };

// Tag pages that differ only by case ("GPU" vs "gpu") are two URLs on Linux prod but
// collide on macOS builds, so links break depending on where the site was built. Fail fast.
hexo.extend.filter.register('before_generate', function () {
  const seen = new Map();
  this.locals.get('tags').forEach((t) => {
    const k = t.slug.toLowerCase();
    if (seen.has(k) && seen.get(k) !== t.name) throw new Error(`Tag case collision: "${seen.get(k)}" vs "${t.name}". Use one spelling in front matter.`);
    seen.set(k, t.name);
  });
});
