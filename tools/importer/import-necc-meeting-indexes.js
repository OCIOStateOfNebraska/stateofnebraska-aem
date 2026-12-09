/* eslint-disable */
/* global WebImporter */
// NECC committee meeting index pages: /meetings/<committee>/index, one per committee in
// necc-url-map.json "meetings", each with a Linked Card Grid of its year pages (newest first).
// Run against https://childrens.nebraska.gov/Meetings/PastMeetingDocs.html (the source page that
// lists every committee's meeting years); one input produces one document per committee.

import urlMap from './necc-url-map.json';

function el(document, tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  children.forEach((c) => node.append(typeof c === 'string' ? document.createTextNode(c) : c));
  return node;
}

function buildIndex(document, slug, group) {
  const main = document.createElement('div');
  main.append(el(document, 'h1', {}, `${group.name} Meeting Documents`));
  main.append(document.createElement('hr'));

  main.append(el(document, 'p', {},
    'Agendas, minutes and meeting handouts from past meetings of the ',
    el(document, 'a', { href: group.page }, group.name),
    ', by year.'));

  const years = Object.keys(group.years).sort((a, b) => b - a);
  const rows = years.map((year) => {
    const cell = document.createElement('div');
    cell.append(el(document, 'h2', {}, year));
    cell.append(el(document, 'p', {}, el(document, 'a', { href: group.years[year].path }, `${group.name} ${year} meeting documents`)));
    return [cell];
  });
  main.append(WebImporter.Blocks.createBlock(document, { name: 'Linked Card Grid', cells: rows }));

  main.append(WebImporter.Blocks.getMetadataBlock(document, {
    Title: `Meeting Documents ${group.name}`,
    Description: `Past meeting documents of the ${group.name}, organized by year.`,
  }));
  return { element: main, path: `/meetings/${slug}/index`, report: { committee: group.name, years: years.length } };
}

export default {
  transform: ({ document }) => Object.entries(urlMap.meetings || {})
    .map(([slug, group]) => buildIndex(document, slug, group)),
};
