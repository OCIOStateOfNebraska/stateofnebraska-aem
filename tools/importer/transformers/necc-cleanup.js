/* eslint-disable */
/* global WebImporter */

/**
 * NECC (childrens.nebraska.gov) cleanup transformer.
 *
 * Legacy Bootstrap 2 layout: authorable content lives in div.content > div.content-padding.
 *
 * beforeTransform:
 *   - remove comments, scripts/styles, header (div.header, state banner, logo), navbar,
 *     footer (div.footer + trailing body > div.container-fluid > div.row-fluid row),
 *     Google Translate widget, decorative background image(s)
 *   - unwrap one-column "framed link" tables (not subgroup cards, not data tables)
 *     into default content so block parsers never see them
 *   - drop empty <p>&nbsp;</p> spacers and empty links
 * afterTransform:
 *   - flatten the content wrappers so the content sits directly under main
 *   - strip presentational/tracking attributes, drop leftover spacers/empty links
 *   (HTML comments are NOT touched here: parsers may have written field hints)
 */
import { getSourcePageUrl } from './necc-links.js';

const CHROME_SELECTORS = [
  '#Flickr',
  'div.header',
  'div.navbar',
  '.ne-branding',
  '.small-header',
  'div.footer',
  '#google_translate_element',
  '.goog-te-gadget',
  '.skiptranslate',
  '#goog-gt-tt',
  '[class^="VIpgJd-"]',
  'iframe.skiptranslate',
  'a.bottomlinks',
];

const DECORATIVE_IMG_PATTERN = /(wht-trans-bg|bg-image-new|transparent\.png|branding-header|glyphicons|cleardot\.gif|ChildrensLogo|nebraska-logo)/i;

const SUBGROUP_PAGES = ['/activesubgroups.html', '/archivedsubgroups.html'];

const BLOCK_TAGS = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'PRE', 'HR'];

function removeAll(root, selectors) {
  selectors.forEach((sel) => {
    root.querySelectorAll(sel).forEach((el) => el.remove());
  });
}

function removeComments(root) {
  const doc = root.ownerDocument || document;
  const walker = doc.createTreeWalker(root, 128 /* NodeFilter.SHOW_COMMENT */);
  const comments = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.forEach((c) => c.remove());
}

function isBlank(el) {
  // Leftover "|" separators from the source header/footer link rows count as blank too.
  if (/^[\s| ​]*$/.test(el.textContent || '') && !el.querySelector('img, picture, video, iframe, table, hr')) return true;
  const text = (el.textContent || '').replace(/[\s ​]+/g, '');
  return !text && !el.querySelector('img, picture, video, iframe, table, hr');
}

function removeSpacersAndEmptyLinks(root) {
  root.querySelectorAll('a').forEach((a) => {
    const text = (a.textContent || '').replace(/[\s ​]+/g, '');
    if (!text && !a.querySelector('img, picture, svg')) a.remove();
  });
  root.querySelectorAll('p').forEach((p) => {
    if (isBlank(p)) p.remove();
  });
}

/** Convert the contents of a table cell (or nested div) into block-level nodes. */
function cellToBlocks(cell, doc, out) {
  let para = null;
  const flush = () => {
    if (para && !isBlank(para)) out.push(para);
    para = null;
  };
  Array.from(cell.childNodes).forEach((node) => {
    if (node.nodeType === 1 && (node.tagName === 'DIV' || node.tagName === 'CENTER' || node.tagName === 'SPAN' && node.querySelector(BLOCK_TAGS.join(',')))) {
      flush();
      cellToBlocks(node, doc, out);
    } else if (node.nodeType === 1 && BLOCK_TAGS.includes(node.tagName)) {
      flush();
      out.push(node);
    } else if (node.nodeType === 1 || (node.nodeType === 3 && node.textContent.trim())) {
      if (!para) para = doc.createElement('p');
      para.append(node);
    } else if (node.nodeType === 3 && para) {
      para.append(node);
    }
  });
  flush();
}

function isOneColumn(table) {
  const rows = Array.from(table.rows || []);
  if (!rows.length) return false;
  return rows.every((tr) => tr.cells.length <= 1);
}

function unwrapFramedLinkTables(root, doc, pageUrl) {
  let path = '/';
  try { path = new URL(pageUrl).pathname.toLowerCase(); } catch (e) { /* ignore */ }
  if (SUBGROUP_PAGES.includes(path)) return;

  const tables = Array.from(root.querySelectorAll('div.content-padding table'))
    .filter((t) => t.getAttribute('width') !== '45%' && t.getAttribute('width') !== '100%')
    // innermost first so nested framed tables unwrap cleanly
    .reverse();
  tables.forEach((table) => {
    if (!table.isConnected || !isOneColumn(table)) return;
    const blocks = [];
    Array.from(table.rows).forEach((tr) => {
      const cell = tr.cells[0];
      if (!cell) return;
      const before = blocks.length;
      cellToBlocks(cell, doc, blocks);
      // a row that only yielded inline content already became one <p>
      if (blocks.length === before && !isBlank(cell)) {
        const p = doc.createElement('p');
        p.append(...Array.from(cell.childNodes));
        blocks.push(p);
      }
    });
    const frag = doc.createDocumentFragment();
    blocks.forEach((b) => frag.append(b));
    table.replaceWith(frag);
  });
}

function removeTrailingFooterRows(root) {
  root.querySelectorAll('div.container-fluid > div.row-fluid').forEach((row) => {
    const container = row.parentElement;
    if (!container || container.closest('.content-padding')) return;
    if (container.parentElement !== root && container.parentElement !== root.ownerDocument.body) return;
    if (row.querySelector('.content-padding')) return;
    row.remove();
  });
}

function removeDecorativeImages(root) {
  root.querySelectorAll('div.content > img').forEach((img) => img.remove());
  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (DECORATIVE_IMG_PATTERN.test(src) && !img.closest('.content-padding')) img.remove();
    else if (/wht-trans-bg|bg-image-new/i.test(src)) img.remove();
  });
}

function flattenContent(root) {
  const content = root.querySelector('div.content-padding');
  if (!content) return;
  // innermost wrapper that holds all content (div.row-fluid > div.span12)
  let inner = content;
  for (;;) {
    const kids = Array.from(inner.children);
    if (kids.length === 1 && kids[0].tagName === 'DIV' && !kids[0].className.match(/\b(table|metadata|section-metadata)\b/)) {
      inner = kids[0];
    } else break;
  }
  // keep content, drop everything else around it, but preserve block tables / section
  // breaks other transformers placed directly under main (e.g. Metadata, Section Metadata)
  const nodes = Array.from(inner.childNodes);
  const kept = Array.from(root.children).filter((n) => n.tagName === 'TABLE' || n.tagName === 'HR');
  const leading = kept.filter((n) => n.compareDocumentPosition(content) & 4 /* FOLLOWING */);
  const trailing = kept.filter((n) => !leading.includes(n));
  Array.from(root.childNodes).forEach((n) => n.remove());
  leading.forEach((n) => root.append(n));
  nodes.forEach((n) => root.append(n));
  trailing.forEach((n) => root.append(n));
}

export default function transform(hookName, element, payload) {
  const doc = (payload && payload.document) || element.ownerDocument || document;

  if (hookName === 'beforeTransform') {
    removeComments(element);
    removeAll(element, ['script', 'style', 'noscript', 'link', 'meta', 'object', 'embed']);
    removeAll(element, CHROME_SELECTORS);
    removeTrailingFooterRows(element);
    removeDecorativeImages(element);
    unwrapFramedLinkTables(element, doc, getSourcePageUrl(payload || {}));
    removeSpacersAndEmptyLinks(element);
  }

  if (hookName === 'afterTransform') {
    flattenContent(element);
    removeAll(element, ['script', 'style', 'noscript', 'link', 'form', 'input', 'button']);
    element.querySelectorAll('[style], [align], [onclick], [onload], [onmouseover], [data-toggle], [data-target]').forEach((el) => {
      ['style', 'align', 'onclick', 'onload', 'onmouseover', 'data-toggle', 'data-target'].forEach((attr) => el.removeAttribute(attr));
    });
    removeSpacersAndEmptyLinks(element);
  }
}
