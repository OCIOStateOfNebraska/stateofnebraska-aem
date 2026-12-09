/* eslint-disable */
/* global WebImporter */

/**
 * NECC (childrens.nebraska.gov) info-card-grid parser.
 *
 * Source: one-column "subgroup" tables (table[width="45%"]) on ActiveSubgroups /
 * ArchivedSubgroups. Row 1 holds an h4 (usually a linked committee name), the
 * following rows list workgroups / subcommittees (some linked).
 *
 * Output: one card row per source table with a single content cell:
 *   <h3>{h4 content, links kept}</h3><ul><li>{row content}</li>...</ul>
 *
 * Grouping: tables that follow each other (separated only by blank spacer
 * paragraphs / whitespace) form one info-card-grid block. The first table of a run
 * builds the block for the whole run; the other tables of the run are marked and
 * removed, so later parse() calls on them are no-ops.
 *
 * Links are kept as-is (raw href) - necc-links.js rewrites them afterwards.
 */

const DONE_ATTR = 'data-necc-card-grouped';
const BLANK_RE = /[\s ​]+/g;

function textOf(el) {
  return (el.textContent || '').replace(BLANK_RE, '');
}

function isCardTable(el) {
  return !!el && el.nodeType === 1 && el.tagName === 'TABLE' && el.getAttribute('width') === '45%';
}

/** Blank spacer between cards: <p>&nbsp;</p>, <br>, empty <div>. */
function isSpacer(el) {
  if (!el || el.nodeType !== 1) return false;
  if (!['P', 'DIV', 'BR', 'SPAN', 'CENTER'].includes(el.tagName)) return false;
  return !textOf(el) && !el.querySelector('img, picture, table, iframe, video, hr');
}

function rowsOf(table) {
  return Array.from(table.rows || table.querySelectorAll(':scope > tbody > tr, :scope > tr'));
}

function removeEmptyLinks(root) {
  root.querySelectorAll('a').forEach((a) => {
    if (!textOf(a) && !a.querySelector('img, picture, svg')) a.remove();
  });
}

/** Move the inline content of a cell into target, unwrapping layout wrappers. */
function appendInline(source, target) {
  Array.from(source.childNodes).forEach((node) => {
    if (node.nodeType === 1 && ['DIV', 'CENTER', 'FONT', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P'].includes(node.tagName)) {
      if (target.childNodes.length && node.tagName !== 'FONT') target.append(' ');
      appendInline(node, target);
    } else {
      target.append(node);
    }
  });
}

function trimNode(el) {
  // collapse leading/trailing whitespace text
  while (el.firstChild && el.firstChild.nodeType === 3 && !el.firstChild.textContent.trim()) el.firstChild.remove();
  while (el.lastChild && el.lastChild.nodeType === 3 && !el.lastChild.textContent.trim()) el.lastChild.remove();
  if (el.firstChild && el.firstChild.nodeType === 3) el.firstChild.textContent = el.firstChild.textContent.replace(/^\s+/, '');
  if (el.lastChild && el.lastChild.nodeType === 3) el.lastChild.textContent = el.lastChild.textContent.replace(/\s+$/, '');
  el.querySelectorAll('a').forEach((a) => {
    if (a.firstChild && a.firstChild.nodeType === 3) a.firstChild.textContent = a.firstChild.textContent.replace(/^\s+/, '');
    if (a.lastChild && a.lastChild.nodeType === 3) a.lastChild.textContent = a.lastChild.textContent.replace(/\s+$/, '');
  });
  return el;
}

function buildCard(table, document) {
  const rows = rowsOf(table).filter((tr) => tr.cells && tr.cells[0]);
  rows.forEach((tr) => removeEmptyLinks(tr));
  const contentRows = rows.filter((tr) => textOf(tr.cells[0]) || tr.cells[0].querySelector('img, picture'));
  if (!contentRows.length) return null;

  // heading: the row holding the h4 (normally the first one), else the first row
  let headRow = contentRows.find((tr) => tr.querySelector('h1, h2, h3, h4, h5, h6')) || contentRows[0];
  if (contentRows.indexOf(headRow) > 0) headRow = contentRows[0];
  const sourceHeading = headRow.querySelector('h1, h2, h3, h4, h5, h6') || headRow.cells[0];

  const h3 = document.createElement('h3');
  appendInline(sourceHeading, h3);
  trimNode(h3);

  const cell = [h3];
  const items = contentRows.filter((tr) => tr !== headRow);
  if (items.length) {
    const ul = document.createElement('ul');
    items.forEach((tr) => {
      const li = document.createElement('li');
      appendInline(tr.cells[0], li);
      trimNode(li);
      if (textOf(li)) ul.append(li);
    });
    if (ul.children.length) cell.push(ul);
  }
  return cell;
}

export default function parse(element, { document, params }) {
  // already consumed by the first table of its run
  if (element.hasAttribute(DONE_ATTR)) return;

  // collect the run of consecutive card tables starting at this element
  const run = [element];
  const spacers = [];
  let next = element.nextElementSibling;
  while (next) {
    if (isCardTable(next)) {
      run.push(next);
    } else if (isSpacer(next)) {
      spacers.push(next);
    } else {
      break;
    }
    next = next.nextElementSibling;
  }
  // spacers after the last card stay (cleanup removes them); drop only inner ones
  const lastCard = run[run.length - 1];
  spacers
    .filter((s) => s.compareDocumentPosition(lastCard) & 4 /* lastCard follows s */)
    .forEach((s) => s.remove());

  const cells = [];
  run.forEach((table) => {
    const card = buildCard(table, document);
    if (card) cells.push([card]);
  });

  run.slice(1).forEach((table) => {
    table.setAttribute(DONE_ATTR, '');
    table.remove();
  });

  if (!cells.length) {
    element.remove();
    return;
  }

  const block = WebImporter.Blocks.createBlock(document, { name: 'info-card-grid', cells });
  element.replaceWith(block);
}
