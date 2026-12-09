/* eslint-disable */
/* global WebImporter */

/**
 * NECC (childrens.nebraska.gov) link rewrite transformer.
 *
 * afterTransform: rewrites every <a href> using tools/importer/necc-url-map.json
 *   - pages            -> map.pages target (keeps #hash, drops ?query)
 *   - documents        -> map.docs target (keeps #hash, e.g. #page=3)
 *   - missingOnSource  -> absolute https://childrens.nebraska.gov source URL
 *   - unknown same-host -> absolute https://childrens.nebraska.gov URL + console.warn
 *   - other hosts, mailto:, tel:, javascript:, #anchors -> unchanged
 *
 * Named exports (for the import script):
 *   getSourcePageUrl(payload)   -> the page's original source URL (string)
 *   resolvePagePath(url)        -> new document path for a source page URL, or null
 *   rewriteHref(href, baseUrl)  -> rewritten href (string)
 *
 * JSON import: the importer bundler (@adobe/aem-import-helper -> esbuild) and the
 * transformer validation hook (esbuild) both load .json files natively.
 */
import urlMap from '../necc-url-map.json';

const SOURCE_ORIGIN = 'https://childrens.nebraska.gov';
const SOURCE_HOSTS = ['childrens.nebraska.gov', 'www.childrens.nebraska.gov'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/* ---------- normalization helpers ---------- */

function decodeEntities(str) {
  let out = String(str || '');
  for (let i = 0; i < 3; i += 1) {
    const next = out
      .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(parseInt(d, 10)))
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&');
    if (next === out) break;
    out = next;
  }
  return out;
}

function safeDecode(str) {
  try {
    return decodeURIComponent(str);
  } catch (e) {
    // decode what can be decoded, leave malformed escapes alone
    return str.replace(/(%[0-9a-f]{2})+/gi, (m) => {
      try { return decodeURIComponent(m); } catch (e2) { return m; }
    });
  }
}

/** Decoded, lowercased, index.html-normalized lookup key for a pathname. */
function keyFor(pathname) {
  let p = safeDecode(decodeEntities(pathname || '/'));
  p = p.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  p = p.toLowerCase();
  if (p.endsWith('/index.html') || p.endsWith('/index.htm')) {
    p = p.replace(/index\.html?$/, '');
  }
  return p;
}

function buildLookup(obj) {
  const table = new Map();
  Object.keys(obj || {}).forEach((k) => {
    const key = keyFor(k);
    if (!table.has(key)) table.set(key, obj[k]);
    // treat "/x/" and "/x" consistently for directory-style keys
    if (key.length > 1 && key.endsWith('/')) {
      const alt = key.slice(0, -1);
      if (!table.has(alt)) table.set(alt, obj[k]);
    }
  });
  return table;
}

const PAGES = buildLookup(urlMap.pages);
const DOCS = buildLookup(urlMap.docs);
const FIXED = buildLookup(urlMap.fixedSources);
const MISSING = new Set((urlMap.missingOnSource || []).map(keyFor));

function isSourceHost(hostname) {
  const h = (hostname || '').toLowerCase();
  return SOURCE_HOSTS.includes(h);
}

function isLocalHost(hostname) {
  return LOCAL_HOSTS.includes((hostname || '').toLowerCase());
}

function lookupPage(key) {
  if (PAGES.has(key)) return PAGES.get(key);
  if (key.endsWith('/') && key.length > 1 && PAGES.has(key.slice(0, -1))) return PAGES.get(key.slice(0, -1));
  if (!key.endsWith('/') && PAGES.has(`${key}/`)) return PAGES.get(`${key}/`);
  return null;
}

function lookupDoc(key) {
  if (DOCS.has(key)) return DOCS.get(key);
  if (FIXED.has(key)) {
    const fixedKey = keyFor(FIXED.get(key));
    if (DOCS.has(fixedKey)) return DOCS.get(fixedKey);
  }
  return null;
}

/* ---------- public helpers ---------- */

/**
 * Original source URL of the page being imported. In the importer the document
 * base may be the local proxy, so prefer params.originalURL.
 */
export function getSourcePageUrl(payload = {}) {
  const candidates = [
    payload.params && payload.params.originalURL,
    payload.url,
    payload.document && payload.document.baseURI,
    typeof document !== 'undefined' ? document.baseURI : null,
  ];
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    if (!c) continue;
    try {
      const u = new URL(c);
      if (isSourceHost(u.hostname)) return `${SOURCE_ORIGIN}${u.pathname}`;
      if (isLocalHost(u.hostname) && u.pathname && u.pathname !== '/') {
        return `${SOURCE_ORIGIN}${u.pathname}`;
      }
    } catch (e) { /* try next */ }
  }
  return `${SOURCE_ORIGIN}/`;
}

/** New document path for a source page URL (or pathname), from map.pages; null if unmapped. */
export function resolvePagePath(url) {
  if (!url) return null;
  let pathname = url;
  try {
    pathname = new URL(url, `${SOURCE_ORIGIN}/`).pathname;
  } catch (e) { /* use as-is */ }
  return lookupPage(keyFor(pathname));
}

/** Rewrite a single href. Returns the original href when it should stay unchanged. */
export function rewriteHref(rawHref, baseUrl) {
  if (rawHref == null) return rawHref;
  const href = decodeEntities(rawHref).trim();
  if (!href || href.startsWith('#')) return rawHref;
  if (/^(mailto|tel|sms|javascript|data|ftp):/i.test(href)) return rawHref;

  let u;
  try {
    u = new URL(href, baseUrl || `${SOURCE_ORIGIN}/`);
  } catch (e) {
    return rawHref;
  }
  if (!/^https?:$/.test(u.protocol)) return rawHref;
  if (!isSourceHost(u.hostname) && !isLocalHost(u.hostname)) return rawHref;

  const key = keyFor(u.pathname);
  const hash = u.hash || '';

  if (MISSING.has(key)) {
    return `${SOURCE_ORIGIN}${u.pathname}${hash}`;
  }
  const page = lookupPage(key);
  if (page) return `${page}${hash}`;
  const doc = lookupDoc(key);
  if (doc) return `${doc}${hash}`;
  // Some source file names contain "#" (e.g. "Procedure #2-2016"), which URL parsing treats as a hash.
  if (hash) {
    const withHash = lookupDoc(keyFor(`${u.pathname}${hash}`));
    if (withHash) return withHash;
  }

  const absolute = `${SOURCE_ORIGIN}${u.pathname}${u.search}${hash}`;
  console.warn(`[necc-links] unmapped same-host link: ${rawHref} -> ${absolute}`);
  return absolute;
}

export default function transform(hookName, element, payload) {
  if (hookName === 'afterTransform') {
    const baseUrl = getSourcePageUrl(payload);
    element.querySelectorAll('a[href]').forEach((a) => {
      const raw = a.getAttribute('href');
      const next = rewriteHref(raw, baseUrl);
      if (next !== raw) a.setAttribute('href', next);
    });
  }
}
