'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SITE_NAME = 'How.nz';
const DEFAULT_IMAGE = 'assets/images/ai-development-card.png';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&[a-z#0-9]+;/gi, ' ');
const text = (html) => decode(String(html || '').replace(/<(script|style|figure|pre)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function clip(s, max) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[\s,;:.\-]+$/, '') + '…';
}

hexo.extend.filter.register('after_post_render', function (data) {
  if (data.layout !== 'post' && data.source && !data.source.startsWith('_posts/')) return data;
  const fix = (c) => {
  c = c.replace(/^\s*<h1[^>]*>([\s\S]*?)<\/h1>\s*/, (m, inner) => (norm(text(inner)) === norm(data.title) ? '' : m));
  c = c.replace(/<h1(\s|>)/g, '<h2$1').replace(/<\/h1>/g, '</h2>');
  c = c.replace(/<figure class="highlight/g, '<figure tabindex="0" class="highlight');
  c = c.replace(/<pre>(?!<code)/g, '<pre tabindex="0">').replace(/<pre><code/g, '<pre tabindex="0"><code');
  c = c.replace(/<img(?![^>]*\balt=)([^>]*)>/g, (m, a) => `<img alt="${esc(data.title || '')}"${a}>`);
  return c.replace(/<img(?![^>]*\bloading=)/g, '<img loading="lazy"');
  };
  if (data.content) data.content = fix(data.content);
  if (data.excerpt) data.excerpt = fix(data.excerpt);
  return data;
}, 20);

function summary(post, max) {
  const d = post.description || post.desc;
  let s = d ? String(d) : text(post.excerpt || post.content);
  s = clip(s, max);
  if (s.length < 70) s = (s ? s.replace(/[.\s]*$/, '. ') : '') + 'AI and software engineering notes by Lee Penkman on How.nz.';
  return s;
}
hexo.extend.helper.register('hownz_summary', function (post, max) { return summary(post, max || 280); });

hexo.extend.helper.register('hownz_page_heading', function () {
  const { page } = this;
  if (this.is_tag()) return page.tag ? `Posts tagged ${page.tag}` : 'Tags';
  if (this.is_category()) return page.category ? `${page.category} posts` : 'Categories';
  if (this.is_month()) return `Archives ${page.year}/${page.month}`;
  if (this.is_year()) return `Archives ${page.year}`;
  return 'Archives';
});

const DESC_OVERRIDE = {
  'top-programming-problems': 'A short list of the programming problems that keep coming up in real projects, from network usage to memory, with practical notes on spotting and fixing them.',
  'javascript-this-new-and-object-oriented-programming': 'What is wrong with this snippet? A walkthrough of how this and new behave in JavaScript, and how to write object oriented code that works as expected.',
  'hello-world': 'Welcome to How.nz, a blog about web development, machine learning and shipping software products by Lee Penkman.',
};

hexo.extend.helper.register('hownz_meta', function () {
  const { page, config, theme } = this;
  const base = config.url.replace(/\/+$/, '');
  const abs = (u) => (/^https?:\/\//.test(u) ? u : base + '/' + String(u).replace(/^\/+/, ''));
  const pagePath = (page.path || '').replace(/index\.html$/, '');
  const canonical = abs(pagePath);
  const pageNum = page.current && page.current > 1 ? ` - Page ${page.current}` : '';
  const isPost = this.is_post();
  let title, desc, type = 'website', image = abs(DEFAULT_IMAGE);

  if (this.is_home()) {
    title = `${SITE_NAME} - AI Development Blog by Lee Penkman${pageNum}`;
    desc = config.description;
  } else if (isPost || this.is_page()) {
    title = `${page.title || "Untitled"} - ${SITE_NAME}`;
    desc = summary(page, 158);
    const slugKey = path.basename(page.source || page.slug || '', path.extname(page.source || ''));
    if (DESC_OVERRIDE[slugKey]) desc = DESC_OVERRIDE[slugKey];
    if (isPost) type = 'article';
    if (isPost) {
      const source = page.source || page.slug || page.path;
      const slug = path.basename(source, path.extname(source));
      image = abs(`og/${slug}.png`);
    } else {
      const img = page.thumbnailImage || page.coverImage || ((page.content || '').match(/<img[^>]+src="([^"]+)"/) || [])[1];
      if (img && !/^data:/.test(img)) image = /^https?:|^\//.test(img) ? abs(img) : abs(pagePath + img);
    }
  } else {
    let label = 'Archives';
    if (this.is_tag()) label = page.tag ? `Posts tagged ${page.tag}` : 'Tags';
    else if (this.is_category()) label = page.category ? `${page.category} posts` : 'Categories';
    else if (this.is_month()) label = `Archives ${page.year}/${page.month}`;
    else if (this.is_year()) label = `Archives ${page.year}`;
    title = `${label}${pageNum} | ${SITE_NAME} AI Development Blog`;
    desc = `${label} on ${SITE_NAME}: practical AI, ML inference, GPU and software engineering posts by Lee Penkman.`;
  }

  const author = { '@type': 'Person', name: config.author, url: 'https://app.nz', sameAs: ['https://github.com/lee101', 'https://nz.linkedin.com/in/leepenkman', 'https://x.com/LeeLeePenkman'] };
  const publisher = { '@type': 'Organization', name: SITE_NAME, url: base, logo: { '@type': 'ImageObject', url: abs(DEFAULT_IMAGE) } };
  let ld;
  if (isPost) {
    ld = {
      '@context': 'https://schema.org', '@type': 'BlogPosting', headline: String(page.title).slice(0, 110), description: desc,
      image: [image], datePublished: page.date.toISOString(), dateModified: (page.updated || page.date).toISOString(),
      author, publisher, mainEntityOfPage: { '@type': 'WebPage', '@id': canonical }, url: canonical,
    };
    if (page.tags && page.tags.length) ld.keywords = page.tags.map((t) => t.name).join(', ');
  } else {
    ld = { '@context': 'https://schema.org', '@type': 'WebSite', name: `${SITE_NAME} AI Development Blog`, url: base + '/', description: config.description, author, publisher };
  }

  const tw = theme.author && theme.author.twitter;
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:title" content="${esc(page.title && !this.is_home() ? page.title : title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta property="og:locale" content="en_US">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(page.title && !this.is_home() ? page.title : title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
  ];
  if (isPost || image.endsWith(DEFAULT_IMAGE)) tags.push('<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">');
  if (tw) tags.push(`<meta name="twitter:creator" content="@${esc(tw)}">`);
  if (isPost) {
    tags.push(`<meta property="article:published_time" content="${page.date.toISOString()}">`);
    (page.tags ? page.tags.toArray() : []).forEach((t) => tags.push(`<meta property="article:tag" content="${esc(t.name)}">`));
  }
  const lds = [ld];
  if (isPost) {
    const crumbs = [{ name: 'Home', item: base + '/' }];
    const ptags = page.tags ? page.tags.toArray() : [];
    if (ptags.length) {
      const t = ptags.slice().sort((a, b) => b.length - a.length)[0];
      crumbs.push({ name: t.name, item: abs(t.path) });
    }
    crumbs.push({ name: String(page.title), item: canonical });
    lds.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, ...c })) });
  }
  for (const l of lds) tags.push(`<script type="application/ld+json">${JSON.stringify(l).replace(/</g, '\\u003c')}</script>`);
  return tags.join('\n    ');
});

const THEME_CSS = 'style-hpdbsh1pzwzzvxwrpc53c3jjgs60okmwcnshclnphy7txuo7lzjsrnlemvgn.min.css';
const COLOR_FIX = { '#9eabb3': '#5f6b73', '#349ef3': '#0a66b7', '#969896': '#6b6d6b', '#0086b3': '#00698c', '#df5000': '#b03f00', '#63a35c': '#3a7a33', '#aaa': '#6e6e6e', '#88909a': '#5f6b73' };
let cssCache;
function a11yCss() {
  if (cssCache) return cssCache;
  let css = fs.readFileSync(path.join(hexo.theme_dir, 'source/assets/css', THEME_CSS), 'utf8');
  for (const [from, to] of Object.entries(COLOR_FIX)) css = css.replace(new RegExp(from + '(?![0-9a-fA-F])', 'gi'), to);
  css = css.replace(/font-display:block/g, 'font-display:swap');
  css = css.replace(/url\(\.\.\/fonts\/((?:merriweather|open-sans)[a-z-]*)\.ttf\) format\("truetype"\)/g, 'url(../fonts/$1.woff2) format("woff2"),url(../fonts/$1.ttf) format("truetype")');
  css = css.replace(/@font-face\{(?![^}]*font-display)/g, '@font-face{font-display:swap;');
  css += '.post-content a,.postShorten-excerpt p a,.postShorten-content p a,#footer a{text-decoration:underline;text-underline-offset:2px}'
    + '.hownz-pagetitle{margin:0 0 20px;font-size:2.4rem}.hownz-intro{margin:0 0 30px;padding-bottom:20px;border-bottom:1px solid #eef2f8}.hownz-intro h1{margin:0 0 8px;font-size:2.6rem}.hownz-intro p{margin:0;color:#4a555c}.hownz-intro a{text-decoration:underline}.hownz-intro p.hownz-intro-tool{margin-top:10px;font-weight:600;color:#24292e}'
    + '.hownz-share{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:30px 0 10px}.hownz-share strong{margin-right:4px;color:#4a555c}'
    + '.hownz-share a,.hownz-share button{display:inline-flex;align-items:center;box-sizing:border-box;min-height:36px;padding:6px 14px;border:1px solid #c6cbd1;border-radius:18px;background:#fff;color:#24292e;font:600 1.4rem/1.2 "Open Sans",sans-serif;text-decoration:none;margin:0;cursor:pointer}'
    + '.hownz-share a:hover,.hownz-share button:hover{border-color:#0a66b7;color:#0a66b7}'
    + '.hownz-bio{display:flex;gap:18px;margin:20px 0 10px;padding:20px;border:1px solid #eef2f8;border-radius:8px;background:#fafbfc}.hownz-bio img{border-radius:50%;flex:none;align-self:flex-start;width:80px;height:80px;margin:0}.hownz-bio li{margin:0;line-height:1.6}'
    + '.hownz-bio h2{margin:0 0 6px;font-size:1.9rem}.hownz-bio p{margin:0 0 8px;font-size:1.5rem;line-height:1.6}.hownz-bio ul{display:flex;flex-wrap:wrap;gap:6px 14px;margin:0;padding:0;list-style:none;font-size:1.4rem}.hownz-bio a{text-decoration:underline}'
    + '@media (max-width:480px){.hownz-bio{flex-direction:column}}'
    + '#footer .portfolio-links{margin-top:1.5rem;padding-top:1.25rem;border-top:1px solid rgba(0,0,0,.08)}#footer .portfolio-links>div{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.45rem 1.25rem;margin-top:.75rem}#footer .portfolio-links a{font-size:1.3rem;overflow-wrap:anywhere}'
    + '@media (max-width:767px){#footer .portfolio-links>div{grid-template-columns:repeat(2,minmax(0,1fr))}}'
    + 'figure.highlight:focus,pre:focus{outline:2px solid #0a66b7;outline-offset:2px}'
    + '.hownz-crumbs{font-size:1.3rem;margin:0 0 8px;color:#5f6b73}.hownz-crumbs a{color:#0a66b7;text-decoration:none;display:inline-block;padding:6px 0}.hownz-crumbs a:hover{text-decoration:underline}'
    + '.hownz-readtime{display:inline-block;font-size:1.3rem;color:#5f6b73;margin-top:2px}.hownz-readtime:before{content:"\\00b7";margin:0 6px 0 0}'
    + '.post-meta{display:inline-block;margin-right:6px}'
    + '.hownz-toc{margin:10px 0 28px;padding:14px 18px;border:1px solid #e3e8ef;border-radius:8px;background:#f8fafc;font-size:1.5rem}.hownz-toc summary{cursor:pointer;font-weight:700;padding:4px 0;font-family:"Open Sans",sans-serif}.hownz-toc ol{margin:8px 0 0;padding-left:22px}.hownz-toc li{margin:4px 0;line-height:1.5}.hownz-toc a{text-decoration:none}.hownz-toc ol.hownz-toc-plain{list-style:none;padding-left:4px}.hownz-toc a:hover{text-decoration:underline}'
    + '.hownz-related{margin:34px 0 10px}.hownz-related h2{font-size:2rem;margin:0 0 12px}.hownz-related ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}'
    + '.hownz-related li{margin:0}.hownz-related li a{display:block;height:100%;box-sizing:border-box;padding:14px 16px;border:1px solid #e3e8ef;border-radius:8px;text-decoration:none;color:#24292e;transition:border-color .15s,box-shadow .15s}'
    + '.hownz-related li a:hover,.hownz-related li a:focus-visible{border-color:#0a66b7;box-shadow:0 2px 10px rgba(10,102,183,.12)}.hownz-related strong{display:block;font:700 1.55rem/1.35 "Open Sans",sans-serif;color:#0a4f8c;margin-bottom:6px}.hownz-related span{display:block;font-size:1.35rem;line-height:1.5;color:#4a555c}'
    + '.hownz-related-more{margin:14px 0 0;font-size:1.4rem}'
    + '@media (max-width:600px){.hownz-related ul{grid-template-columns:1fr}}'
    + '.hownz-tools{display:grid;gap:12px;margin:20px 0 30px}.hownz-tool{display:block;padding:18px 20px;border:1px solid #e3e8ef;border-radius:10px;text-decoration:none!important;color:#24292e}.hownz-tool:hover{border-color:#0a66b7;box-shadow:0 2px 12px rgba(10,102,183,.14)}.hownz-tool strong{display:block;font:700 1.9rem/1.3 "Open Sans",sans-serif;color:#0a4f8c;margin-bottom:6px}.hownz-tool span{font-size:1.5rem;line-height:1.55;color:#4a555c}'
    + '.vc-lede{font-size:1.7rem}.vc{margin:20px 0;padding:18px;border:1px solid #e3e8ef;border-radius:10px;background:#f8fafc}.vc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 18px}.vc-grid3{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:12px}'
    + '.vc label{display:flex;flex-direction:column;gap:6px;font:600 1.4rem/1.3 "Open Sans",sans-serif;color:#24292e}.vc label output{font-weight:700;color:#0a66b7}.vc input,.vc select{font:400 1.6rem/1.3 "Open Sans",sans-serif;min-height:42px;padding:8px 10px;border:1px solid #c6cbd1;border-radius:6px;background:#fff;color:#24292e;width:100%;box-sizing:border-box}'
    + '.vc input[type=range]{padding:0;border:0;background:none;accent-color:#0a66b7}.vc-adv{grid-column:1/-1}.vc-adv summary{cursor:pointer;font:600 1.4rem "Open Sans",sans-serif;padding:8px 0;color:#0a66b7}'
    + '.vc-out{margin:10px 0 30px}.vc-total{font:700 4.2rem/1.1 "Open Sans",sans-serif;color:#0a4f8c;margin-bottom:12px}.vc-total small{font-size:1.5rem;font-weight:600;color:#4a555c;margin-left:6px}'
    + '.vc-bar{display:flex;height:22px;border-radius:6px;overflow:hidden;background:#eef2f8}.vc-bar span{display:block;height:100%;transition:width .25s}'
    + '.vc-legend{list-style:none;padding:0;margin:10px 0 0;display:flex;flex-wrap:wrap;gap:6px 18px;font-size:1.4rem}.vc-legend li{margin:0}.vc-legend i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:6px;vertical-align:-1px}'
    + '.vc-gpus{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}.vc-gpu{padding:10px 12px;border-radius:8px;border:1px solid #e3e8ef;font-size:1.35rem;line-height:1.4}.vc-gpu strong{display:block;font-family:"Open Sans",sans-serif}.vc-gpu span{color:#4a555c;display:block}.vc-gpu em{font-style:normal;font-weight:700;display:block}.vc-gpu .vc-tps{color:#0a4f8c;font-weight:700;margin-top:2px}'
    + '.vc-gpu.ok{background:#ecf8f1;border-color:#9fd8b8}.vc-gpu.ok em{color:#1d6b44}.vc-gpu.multi{background:#fff7ec;border-color:#f1cc98}.vc-gpu.multi em{color:#8a4b00}.vc-gpu.no{background:#fafafa;color:#6e6e6e}.vc-gpu.no em{color:#9b2c2c}'
    + '.vc-models{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 16px;padding-left:20px}.vc-models li{margin:0;padding:4px 0}.vc-cta{display:inline-block;padding:10px 18px;border-radius:8px;background:#0a66b7;color:#fff!important;text-decoration:none!important;font:700 1.5rem "Open Sans",sans-serif}.vc-cta:hover{background:#08528f}'
    + '.vc-note{font-size:1.35rem;color:#4a555c;margin-top:14px}'
    + '.cc-tablewrap{overflow-x:auto;margin:16px 0 6px;border:1px solid #e3e8ef;border-radius:8px}.cc-table{width:100%;border-collapse:collapse;font-size:1.4rem;margin:0}.cc-table th,.cc-table td{padding:9px 12px;text-align:left;border-bottom:1px solid #eef2f8;white-space:nowrap}.cc-table thead th{background:#f8fafc;font-family:"Open Sans",sans-serif;position:sticky;top:0}'
    + '.cc-table tbody tr{cursor:pointer}.cc-table tbody tr:hover,.cc-table tbody tr:focus{background:#eef5fc;outline:none}.cc-count{font-size:1.3rem;color:#5f6b73;margin:0 0 20px}'
    + '.cc-card{margin-top:14px;padding:14px 16px;background:#fff;border:1px solid #9fc3e6;border-radius:8px}.cc-card h3{margin:0 0 10px;font-size:2rem}.cc-card h3 span{display:block;font-size:1.4rem;font-weight:600;color:#4a555c;margin-top:2px}'
    + '.cc-card dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 14px;margin:0;font-size:1.45rem;line-height:1.5}.cc-card dt{font-weight:700;font-family:"Open Sans",sans-serif}.cc-card dd{margin:0;overflow-wrap:anywhere}.cc-y{color:#1d6b44;font-weight:700}.cc-n{color:#9b2c2c;font-weight:700}'
    + '@media (max-width:600px){.cc-card dl{grid-template-columns:1fr}.cc-card dd{margin-bottom:6px}}'
    + '#btn-open-sidebar{cursor:pointer;padding:12px;margin:-12px}#btn-open-sidebar:focus-visible,#header a:focus-visible{outline:2px solid #0a66b7;outline-offset:2px}'
    + '.postShorten-excerpt_link{display:inline-block;padding:10px 0;margin:-4px 0}#footer .portfolio-links a{display:inline-block;padding:6px 0}'
    + '#header .header-title-link{display:inline-block;padding:12px 4px;margin:-12px -4px}#header .header-right-icon{padding:7px 11px;margin:-7px -11px}'
    + '@media (max-width:600px){.vc-grid{grid-template-columns:1fr}.vc-grid3{grid-template-columns:repeat(3,minmax(0,1fr))}.vc{padding:14px}.vc-gpus{grid-template-columns:repeat(2,minmax(0,1fr))}}';
  const hash = crypto.createHash('sha1').update(css).digest('hex').slice(0, 12);
  cssCache = { css, file: `assets/css/hownz-${hash}.min.css` };
  return cssCache;
}
hexo.extend.generator.register('hownz_css', () => ({ path: a11yCss().file, data: a11yCss().css }));
hexo.extend.helper.register('hownz_css_path', function () { return this.url_for(a11yCss().file); });
