/* eslint-disable */
/* global WebImporter */
// Import script for the NECC "necc-content" template (https://childrens.nebraska.gov).
// Page addresses and every page/document link come from ./necc-url-map.json (see necc-links.js).

import infoCardGridParser from './parsers/info-card-grid.js';
import tableParser from './parsers/table.js';
import cleanupTransformer from './transformers/necc-cleanup.js';
import sectionsTransformer from './transformers/necc-sections.js';
import linksTransformer, { resolvePagePath } from './transformers/necc-links.js';
import correctionsTransformer from './transformers/necc-page-corrections.js';

const PAGE_TEMPLATE = {
  "name": "necc-content",
  "urls": [
    "https://childrens.nebraska.gov/ActiveSubgroups.html",
    "https://childrens.nebraska.gov/ArchivedSubgroups.html",
    "https://childrens.nebraska.gov/Committees/ARCommittee.html",
    "https://childrens.nebraska.gov/Committees/B2ICommittee.html",
    "https://childrens.nebraska.gov/Committees/FCRateCommittee.html",
    "https://childrens.nebraska.gov/Committees/FosterCareRateCommittee2012.html",
    "https://childrens.nebraska.gov/Committees/IVEDemoProjectCommittee2012.html",
    "https://childrens.nebraska.gov/Committees/IVEPenRateSC.html",
    "https://childrens.nebraska.gov/Committees/IVEWaiverSC.html",
    "https://childrens.nebraska.gov/Committees/JuvenileServicesCommittee.html",
    "https://childrens.nebraska.gov/Committees/LOCSubCommittee.html",
    "https://childrens.nebraska.gov/Committees/PsychotropicMedicationCommittee.html",
    "https://childrens.nebraska.gov/Committees/SFACommittee.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsAR20.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsAR21.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsAR22.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsAR23.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsAR24.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsAR25.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsAR26.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I13.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I14.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I15.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I16.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I17.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I18.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I19.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I20.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I21.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I22.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I23.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I24.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I25.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsB2I26.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC13.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC14.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC15.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC16.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC17.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC18.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC19.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC20.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC21.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC22.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC23.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC24.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC25.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsFCRRC26.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsJSC19.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsLOCSC12.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsMeds12.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsMeds14.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsMeds15.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsMeds16.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsMeds17.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsMeds18.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC12.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC13.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC14.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC15.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC16.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC17.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC18.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC19.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC20.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC21.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC22.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC23.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC24.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC25.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNCC26.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNTF17.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsNormalcy16.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsOJS12.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsOJS13.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsOJS14.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsOJS15.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsOJS16.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsOJS17.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsOJS18.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA15.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA16.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA18.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA19.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA20.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA21.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA22.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA23.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA24.html",
    "https://childrens.nebraska.gov/Meetings/PastMeetingDocsSFA25.html",
    "https://childrens.nebraska.gov/MemberResources.html",
    "https://childrens.nebraska.gov/News/BillsOfInterest.html",
    "https://childrens.nebraska.gov/News/MembershipOpenings.html",
    "https://childrens.nebraska.gov/Subcommittees/APPLASubcommittee.html",
    "https://childrens.nebraska.gov/Taskforces/LegalPartiesTaskforce.html",
    "https://childrens.nebraska.gov/Taskforces/NormalcyTaskForce.html",
    "https://childrens.nebraska.gov/Taskforces/SFATaskforce.html",
    "https://childrens.nebraska.gov/Taskforces/StructureTaskforce.html",
    "https://childrens.nebraska.gov/Workgroups/B2iEvaluationWorkgroup.html",
    "https://childrens.nebraska.gov/Workgroups/CommunityOwnershipWorkgroup.html",
    "https://childrens.nebraska.gov/Workgroups/DTARWorkgroup.html",
    "https://childrens.nebraska.gov/Workgroups/LOCWorkgroup.html",
    "https://childrens.nebraska.gov/Workgroups/SOCWorkgroup.html",
    "https://childrens.nebraska.gov/Workgroups/TFCWorkgroup.html",
    "https://childrens.nebraska.gov/Workgroups/WorkforceWorkgroup.html",
    "https://childrens.nebraska.gov/contact.html",
    "https://childrens.nebraska.gov/Subcommittees/NormalcySubcommittee.html"
  ],
  "representativeUrl": "https://childrens.nebraska.gov/ActiveSubgroups.html",
  "description": "NECC content pages: subgroup listings, committee/workgroup/subcommittee/taskforce pages, news, contact, member resources and past meeting document pages",
  "blocks": [
    {
      "name": "info-card-grid",
      "instances": [
        "div.content-padding table[width=\"45%\"]"
      ],
      "pageInstances": {
        "https://childrens.nebraska.gov/ActiveSubgroups.html": [
          "div.content-padding table"
        ],
        "https://childrens.nebraska.gov/ArchivedSubgroups.html": [
          "div.content-padding table"
        ]
      }
    },
    {
      "name": "table",
      "instances": [
        "div.content-padding table[width=\"100%\"]"
      ]
    }
  ],
  "urlPattern": "/*",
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
        "info-card-grid",
        "table"
      ],
      "defaultContent": [
        "div.content-padding h1",
        "div.content-padding h2",
        "div.content-padding h3",
        "div.content-padding h4",
        "div.content-padding p",
        "div.content-padding ul",
        "div.content-padding ol",
        "div.content-padding table:not([width=\"45%\"]):not([width=\"100%\"])"
      ]
    }
  ]
};

const parsers = {
  'info-card-grid': infoCardGridParser,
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
