/* eslint-disable */
/* global WebImporter */

/**
 * NECC (childrens.nebraska.gov) table parser.
 *
 * Source: multi-column data tables (table[width="100%"]) on meeting / report pages
 * (Date/Time/Location | Agenda | Meeting Handouts; Year | Report; ...).
 *
 * Output follows the Nebraska Sower table block (blocks/table/table.js and the
 * already-migrated content/meetings/index.plain.html): the block has ONE row with
 * ONE cell that holds a nested <table>. table.js always promotes the first <tr> of
 * that nested table to the header row (text only), so the source's first row
 * becomes the first row here, reduced to plain text.
 *
 * Cell content: layout wrappers (div align=center, center, font) are unwrapped,
 * loose inline content is wrapped in <p>, blank <p>&nbsp;</p> and empty links are
 * dropped. Paragraphs, <br>, lists and <a> elements (raw hrefs, rewritten later
 * by necc-links.js) are kept.
 *
 * rowspan/colspan: flattened to a rectangular grid. The content stays in the
 * top-left slot, the slots it spanned get empty cells (no duplicated links).
 *
 * One-column wrapper tables that only frame a nested data table (e.g.
 * PastMeetingDocsJSC19) are unwrapped; the nested data table becomes the block.
 */

const DONE_ATTR = 'data-necc-table-done';
const BLANK_RE = /[\s ​]+/g;
const BLOCK_TAGS = ['P', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'TABLE', 'HR', 'DL'];
const UNWRAP_TAGS = ['DIV', 'CENTER', 'FONT'];

function textOf(el) {
  return (el.textContent || '').replace(BLANK_RE, '');
}

function hasMedia(el) {
  return !!el.querySelector && !!el.querySelector('img, picture, iframe, video');
}

function isBlank(el) {
  return !textOf(el) && !hasMedia(el);
}

function rowsOf(table) {
  return Array.from(table.querySelectorAll(':scope > tbody > tr, :scope > thead > tr, :scope > tfoot > tr, :scope > tr'));
}

function cellsOf(tr) {
  return Array.from(tr.children).filter((c) => c.tagName === 'TD' || c.tagName === 'TH');
}

/** Flatten a cell's children into block-level nodes (inline runs -> <p>). */
function toBlocks(source, document, out) {
  let para = null;
  const flush = () => {
    if (para) {
      // drop trailing/leading <br>
      while (para.lastChild && (para.lastChild.nodeName === 'BR' || (para.lastChild.nodeType === 3 && !para.lastChild.textContent.trim()))) para.lastChild.remove();
      while (para.firstChild && (para.firstChild.nodeName === 'BR' || (para.firstChild.nodeType === 3 && !para.firstChild.textContent.trim()))) para.firstChild.remove();
      if (!isBlank(para)) out.push(para);
    }
    para = null;
  };
  Array.from(source.childNodes).forEach((node) => {
    if (node.nodeType === 1 && UNWRAP_TAGS.includes(node.tagName)
      && (node.tagName !== 'FONT' || node.querySelector(BLOCK_TAGS.join(',')))) {
      flush();
      toBlocks(node, document, out);
    } else if (node.nodeType === 1 && BLOCK_TAGS.includes(node.tagName)) {
      flush();
      if (!isBlank(node) || node.tagName === 'HR') out.push(node);
    } else if (node.nodeType === 1) {
      if (!para) para = document.createElement('p');
      para.append(node);
    } else if (node.nodeType === 3) {
      if (para) para.append(node);
      else if (node.textContent.trim()) {
        para = document.createElement('p');
        para.append(node);
      }
    }
  });
  flush();
}

function cleanCell(cell, document) {
  const td = document.createElement('td');
  cell.querySelectorAll('a').forEach((a) => {
    if (!textOf(a) && !a.querySelector('img, picture, svg')) a.remove();
  });
  const blocks = [];
  toBlocks(cell, document, blocks);
  blocks.forEach((b) => td.append(b));
  return td;
}

function headerCell(cell, document) {
  const td = document.createElement('td');
  const text = (cell.textContent || '').replace(/[\s ]+/g, ' ').trim();
  if (text) {
    const p = document.createElement('p');
    p.textContent = text;
    td.append(p);
  }
  return td;
}

/** Build a rectangular grid of source cells; spanned slots are null. */
function buildGrid(rows) {
  const grid = [];
  rows.forEach((tr, r) => {
    grid[r] = grid[r] || [];
    let c = 0;
    cellsOf(tr).forEach((cell) => {
      while (grid[r][c] !== undefined) c += 1;
      const rs = Math.max(1, parseInt(cell.getAttribute('rowspan') || '1', 10) || 1);
      const cs = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10) || 1);
      for (let i = 0; i < rs && r + i < rows.length; i += 1) {
        grid[r + i] = grid[r + i] || [];
        for (let j = 0; j < cs; j += 1) {
          grid[r + i][c + j] = i === 0 && j === 0 ? cell : null;
        }
      }
      c += cs;
    });
  });
  const width = grid.reduce((m, row) => Math.max(m, row.length), 0);
  return { grid, width };
}

// Generic link texts in meeting tables ("Meeting Agenda", "Final Meeting Minutes", "Meeting Handouts"...)
// get the row's meeting date appended so every link has a unique, accessible name:
// "Meeting Agenda, November 17, 2026".
const GENERIC_WORD = '((final|draft|revised|approved)\\s+)?(meeting\\s+)?(agenda|minutes|handouts|notes|materials)';
const GENERIC_LINK_RE = new RegExp(`^${GENERIC_WORD}(\\s*(&|and)\\s*${GENERIC_WORD})?$`, 'i');
const MONTH_DATE_RE = /(January|February|March|April|May|June|July|August|September|October|November|December),?\s+\d{1,2}(st|nd|rd|th)?,?\s+\d{4}/i;

function rowDate(tr) {
  const first = tr.querySelector('td');
  const text = (first ? first.textContent : '').replace(/[\s ]+/g, ' ').trim();
  const m = text.match(MONTH_DATE_RE);
  if (!m) return null;
  // normalize to "April 1, 2014" (source sometimes writes "April, 1, 2014" or "April 1st 2014")
  return m[0].replace(/(\d)(st|nd|rd|th)/i, '$1').replace(/^([A-Za-z]+),?\s+/, '$1 ').replace(/(\d{1,2}),?\s+(\d{4})/, '$1, $2');
}

function nameGenericLinks(tr) {
  const date = rowDate(tr);
  if (!date) return;
  Array.from(tr.querySelectorAll('td')).slice(1).forEach((td) => {
    td.querySelectorAll('a').forEach((a) => {
      const text = (a.textContent || '').replace(/[\s ]+/g, ' ').trim();
      if (!GENERIC_LINK_RE.test(text)) return;
      // keep inline formatting (e.g. <strong>) by replacing only the deepest text
      const label = `${text}, ${date}`;
      const strong = a.querySelector('strong, b, em, i');
      if (strong && strong.textContent.replace(/[\s ]+/g, ' ').trim() === text) strong.textContent = label;
      else a.textContent = label;
      // keep a space before a following "&" / text that was separated by the old trailing space
      const next = a.nextSibling;
      if (next && next.nodeType === 3 && next.textContent && !/^\s/.test(next.textContent)) next.textContent = ` ${next.textContent}`;
    });
  });
}

/** Links in one table that share a name but open different files get the row's meeting date too. */
function nameDuplicateLinks(tbody) {
  const rows = Array.from(tbody.children).slice(1);
  const byText = new Map();
  rows.forEach((tr) => tr.querySelectorAll('a').forEach((a) => {
    const text = (a.textContent || '').replace(/[\s ]+/g, ' ').trim();
    if (!text) return;
    if (!byText.has(text)) byText.set(text, []);
    byText.get(text).push({ a, tr });
  }));
  byText.forEach((list, text) => {
    if (new Set(list.map(({ a }) => a.getAttribute('href'))).size < 2) return;
    list.forEach(({ a, tr }) => {
      const date = rowDate(tr);
      if (date && !text.endsWith(date)) a.textContent = `${text}, ${date}`;
    });
  });
}

function buildBlock(table, document) {
  const rows = rowsOf(table);
  const { grid, width } = buildGrid(rows);
  const out = document.createElement('table');
  const tbody = document.createElement('tbody');
  out.append(tbody);
  let headerDone = false;
  grid.forEach((row) => {
    const tr = document.createElement('tr');
    for (let c = 0; c < width; c += 1) {
      const src = row[c];
      if (!src) tr.append(document.createElement('td'));
      else tr.append(headerDone ? cleanCell(src, document) : headerCell(src, document));
    }
    // skip rows that are entirely empty (spacer rows); the header row always stays
    if (headerDone && isBlank(tr)) return;
    if (headerDone) nameGenericLinks(tr);
    headerDone = true;
    tbody.append(tr);
  });
  if (!tbody.children.length) return null;
  nameDuplicateLinks(tbody);
  const cells = [[out]];
  return WebImporter.Blocks.createBlock(document, { name: 'table', cells });
}

function isWrapperTable(table) {
  const rows = rowsOf(table);
  return rows.length > 0
    && rows.every((tr) => cellsOf(tr).length <= 1)
    && !!table.querySelector('table');
}

export default function parse(element, { document, params }) {
  if (element.hasAttribute(DONE_ATTR) || element.closest(`[${DONE_ATTR}]`) !== element && element.closest(`[${DONE_ATTR}]`)) return;

  if (isWrapperTable(element)) {
    // unwrap the frame, turning nested data tables into blocks in place
    element.setAttribute(DONE_ATTR, '');
    const frag = document.createDocumentFragment();
    rowsOf(element).forEach((tr) => {
      const cell = cellsOf(tr)[0];
      if (!cell) return;
      const nested = Array.from(cell.querySelectorAll('table')).filter((t) => !t.parentElement.closest('table') || t.parentElement.closest('table') === element);
      nested.forEach((t) => {
        const block = rowsOf(t).some((r) => cellsOf(r).length > 1) ? buildBlock(t, document) : null;
        if (block) t.replaceWith(block);
      });
      const blocks = [];
      toBlocks(cell, document, blocks);
      blocks.forEach((b) => frag.append(b));
      // blocks created above are <table> elements and were kept by toBlocks
    });
    element.replaceWith(frag);
    return;
  }

  const block = buildBlock(element, document);
  if (!block) {
    element.remove();
    return;
  }
  element.replaceWith(block);
}
