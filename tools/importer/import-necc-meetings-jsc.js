/* eslint-disable */
/* global WebImporter */
// Import script for the NECC "necc-meetings-jsc" template (https://childrens.nebraska.gov).
// Page addresses and every page/document link come from ./necc-url-map.json (see necc-links.js).

import tableParser from './parsers/table.js';
import cleanupTransformer from './transformers/necc-cleanup.js';
import sectionsTransformer from './transformers/necc-sections.js';
import linksTransformer, { resolvePagePath } from './transformers/necc-links.js';
import correctionsTransformer from './transformers/necc-page-corrections.js';

const PAGE_TEMPLATE = {
  "name": "necc-meetings-jsc",
  "urls": [
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC20.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC21.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC22.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC23.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC24.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC25.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC26.html"
  ],
  "representativeUrl": "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC20.html",
  "description": "NECC Juvenile Services Committee past meeting document pages",
  "blocks": [
    {
      "name": "table",
      "instances": [
        "div.content-padding table[width=\"100%\"]"
      ]
    }
  ],
  "urlPattern": "/Meetings/*",
  "sections": [
    {
      "id": "rc1",
      "name": "Main content",
      "selector": [
        "div.content > div.content-padding",
        "div.content-padding",
        "body > div.container-fluid > div.content"
      ],
      "style": null,
      "blocks": [
        "table"
      ],
      "defaultContent": [
        "div.content-padding h1",
        "div.content-padding h2",
        "div.content-padding p",
        "div.content-padding ul"
      ]
    }
  ]
};

const parsers = {
  'table': tableParser,
};

// Late transformers change the DOM (section <hr> markers), so their beforeTransform runs after block discovery.
const sectionTransformers = [sectionsTransformer];
const fragmentTransformers = [];
const lateTransformers = [...sectionTransformers, ...fragmentTransformers];
// Page-scoped corrections (necc-page-corrections.js) run last.
const correctionTransformers = [correctionsTransformer];
// Order in every hook: cleanup, sections, links, corrections.
const transformers = [cleanupTransformer, ...lateTransformers, linksTransformer, ...correctionTransformers];
const earlyTransformers = transformers.filter((fn) => !lateTransformers.includes(fn));
const CATALOG = Boolean(PAGE_TEMPLATE.pageCleanup || PAGE_TEMPLATE.blocks.some((b) => b.pageInstances));

function executeTransformers(hookName, element, payload, list = transformers) {
  const enhancedPayload = { ...payload, template: payload.params?.targets?.template || PAGE_TEMPLATE };
  list.forEach((fn) => {
    try { fn(hookName, element, enhancedPayload); } catch (e) { console.error(`Transformer failed at ${hookName}:`, e); }
  });
}

function findBlocksOnPage(document, template, url) {
  const pageBlocks = [];
  const pageKey = (u) => {
    try { const { origin, pathname } = new URL(u); return `${origin}${pathname.replace(/\/$/, '')}`.toLowerCase(); } catch { return u; }
  };
  const key = pageKey(url);
  const claim = (blockDef, selector) => {
    let matches = [];
    try { matches = document.querySelectorAll(selector); } catch { return; }
    matches.forEach((element) => {
      if (pageBlocks.some((b) => b.element === element || b.element.contains(element) || element.contains(b.element))) return;
      pageBlocks.push({ name: blockDef.name, selector, element });
    });
  };
  template.blocks.forEach((blockDef) => {
    const entry = Object.entries(blockDef.pageInstances || {}).find(([u]) => pageKey(u) === key);
    (entry ? entry[1] : []).forEach((selector) => claim(blockDef, selector));
  });
  template.blocks.forEach((blockDef) => (blockDef.instances || []).forEach((selector) => claim(blockDef, selector)));
  return pageBlocks;
}

function markPageTargets(payload) {
  const { document, params } = payload;
  executeTransformers('beforeTransform', document.body, payload, earlyTransformers);
  const blocks = findBlocksOnPage(document, PAGE_TEMPLATE, params.originalURL).map(({ name, selector, element }, i) => {
    element.setAttribute('data-excat-block', String(i));
    return { name, selector };
  });
  const sections = (PAGE_TEMPLATE.sections || []).map((section, i) => {
    const target = (section.selector || []).map((s) => { try { return document.querySelector(s); } catch { return null; } }).find(Boolean);
    if (!target) return section;
    target.setAttribute('data-excat-section', String(i));
    return { ...section, selector: [`[data-excat-section="${i}"]`] };
  });
  params.targets = { blocks, template: { ...PAGE_TEMPLATE, sections } };
}

// New document path from the NECC address map ("/" -> "/index", "/meetings/" -> "/meetings/index").
function documentPath(originalURL) {
  const mapped = resolvePagePath(originalURL);
  if (mapped) {
    const p = mapped.endsWith('/') ? `${mapped}index` : mapped;
    return WebImporter.FileUtils.sanitizePath(p);
  }
  console.warn(`No NECC address map entry for ${originalURL}; using generated path`);
  const rawPath = new URL(originalURL).pathname.replace(/\/$/, '').replace(/\.html?$/, '');
  return WebImporter.FileUtils.sanitizePath(rawPath === '' ? '/index' : rawPath);
}

export default {
  preprocess: (payload) => {
    if (CATALOG) markPageTargets(payload);
  },
  transform: (payload) => {
    const { document, url, params } = payload;
    const main = document.body;
    params.fragments = [];

    if (!params.targets) markPageTargets(payload);
    const pageBlocks = params.targets.blocks
      .map((block, i) => ({ ...block, element: document.querySelector(`[data-excat-block="${i}"]`) }))
      .filter((block) => block.element);
    executeTransformers('beforeTransform', main, { ...payload, pageBlocks }, lateTransformers);

    pageBlocks.forEach((block) => {
      if (!main.contains(block.element)) return;
      const parser = parsers[block.name];
      if (!parser) return;
      try { parser(block.element, { document, url, params }); } catch (e) { console.error(`Failed to parse ${block.name} (${block.selector}):`, e); }
    });

    // necc-sections.js adds the Metadata block, so no WebImporter.rules.createMetadata here.
    executeTransformers('afterTransform', main, payload);

    WebImporter.rules.transformBackgroundImages(main, document);
    WebImporter.rules.adjustImageUrls(main, url, params.originalURL);

    params.fragments.forEach(({ element }) => {
      executeTransformers('afterTransform', element, payload, earlyTransformers);
      WebImporter.rules.transformBackgroundImages(element, document);
      WebImporter.rules.adjustImageUrls(element, url, params.originalURL);
    });

    return [{
      element: main,
      path: documentPath(params.originalURL),
      report: { title: document.title, template: PAGE_TEMPLATE.name, blocks: pageBlocks.map((b) => b.name) },
    }, ...params.fragments];
  },
};
