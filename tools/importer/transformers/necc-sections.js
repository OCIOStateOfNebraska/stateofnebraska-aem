/* eslint-disable */
/* global WebImporter */

/**
 * NECC (childrens.nebraska.gov) sections transformer.
 *
 * Both NECC templates (necc-content, necc-meetings-jsc) have a single unstyled
 * "Main content" section. Authoring follows the already-migrated pages
 * (content/resources/publications, content/meetings/index):
 *   section 1: the h1 alone
 *   section 2: everything else
 *   last:      Metadata block (Title from the h1, Description)
 *
 * beforeTransform: generic template.sections handling (<hr> before every non-first
 *   section, temporary markers for styled sections) + <hr> right after the page h1.
 *   Sets document.title to the h1 text (source <title> is the generic site name).
 * afterTransform: Section Metadata for styled sections (none today), removes
 *   temporary markers, appends the Metadata block (Title, Description) once.
 */

import urlMap from '../necc-url-map.json';

// Meeting year pages get the title "Meeting Documents <Committee> <year>" (map.meetings).
const MEETING_PAGES = new Map();
Object.values(urlMap.meetings || {}).forEach((group) => {
  Object.entries(group.years || {}).forEach(([year, info]) => {
    MEETING_PAGES.set(info.source.toLowerCase(), { ...info, year, committee: group.name });
  });
});

function meetingInfo(payload) {
  const url = payload && payload.params && payload.params.originalURL;
  if (!url) return null;
  try {
    return MEETING_PAGES.get(new URL(url).pathname.toLowerCase()) || null;
  } catch (e) {
    return null;
  }
}

const MARKER = 'data-excat-section-id';
const H1_MARKER = 'data-necc-h1-break';
const GENERIC_TITLE = /^nebraska child(ren)?'?s commission$/i;

function findSectionEl(root, section) {
  const selectors = Array.isArray(section.selector) ? section.selector : [section.selector];
  for (let i = 0; i < selectors.length; i += 1) {
    const sel = selectors[i];
    if (!sel) continue;
    try {
      const el = root.querySelector(sel);
      if (el) return el;
    } catch (e) { /* invalid selector, try next */ }
  }
  return null;
}

function cleanText(str) {
  return (str || '').replace(/[\s ]+/g, ' ').trim();
}

function pageTitle(root, doc) {
  const h1 = root.querySelector('h1');
  const fromH1 = h1 ? cleanText(h1.textContent) : '';
  if (fromH1) return fromH1;
  const t = cleanText(doc.title);
  return t || 'Nebraska Children\'s Commission';
}

function pageDescription(root, doc) {
  const meta = doc.querySelector('meta[name="description"], meta[property="og:description"]');
  const fromMeta = meta ? cleanText(meta.getAttribute('content')) : '';
  if (fromMeta) return fromMeta;
  // first real paragraph of body copy (skip paragraphs inside tables/blocks)
  const paras = Array.from(root.querySelectorAll('p'))
    .filter((p) => !p.closest('table') && !p.closest('div.metadata, div.section-metadata'));
  for (let i = 0; i < paras.length; i += 1) {
    const text = cleanText(paras[i].textContent);
    if (text.length >= 40) {
      if (text.length <= 160) return text;
      const cut = text.slice(0, 157);
      return `${cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : 157)}...`;
    }
  }
  return '';
}

function hasMetadataBlock(root) {
  return Array.from(root.querySelectorAll('table')).some((t) => {
    const first = t.querySelector('th, td');
    return first && /^metadata$/i.test(cleanText(first.textContent));
  });
}

export default function transform(hookName, element, payload) {
  const doc = (payload && payload.document) || element.ownerDocument || document;
  const template = (payload && payload.template) || {};
  const sections = Array.isArray(template.sections) ? template.sections : [];

  if (hookName === 'beforeTransform') {
    // 1. generic template sections (reverse, while parser targets still exist)
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      const section = sections[i];
      const el = findSectionEl(element, section);
      if (!el) continue;
      if (i > 0 || section.style) {
        const hr = doc.createElement('hr');
        if (section.style) hr.setAttribute(MARKER, section.id);
        el.before(hr);
      }
    }

    // 2. h1 alone in the first section
    const scope = (sections[0] && findSectionEl(element, sections[0])) || element;
    const h1 = scope.querySelector('h1') || element.querySelector('h1');
    if (h1) {
      // Meeting year pages: the h1 matches the page title "Meeting Documents <Committee> <year>".
      const meeting = meetingInfo(payload);
      if (meeting) h1.textContent = meeting.title;
      const hr = doc.createElement('hr');
      hr.setAttribute(H1_MARKER, '');
      h1.after(hr);
      const title = cleanText(h1.textContent);
      if (title && (!doc.title || GENERIC_TITLE.test(cleanText(doc.title)))) doc.title = title;
    }
  }

  if (hookName === 'afterTransform') {
    // 1. Section Metadata for styled sections
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      const section = sections[i];
      const marker = element.querySelector(`hr[${MARKER}="${section.id}"]`);
      const anchor = marker || (section.style ? findSectionEl(element, section) : null);
      if (section.style && anchor) {
        const block = WebImporter.Blocks.createBlock(doc, {
          name: 'Section Metadata',
          cells: { style: section.style },
        });
        if (marker) {
          // place at the end of the section the marker opens
          let end = marker.nextElementSibling;
          while (end && end.nextElementSibling && end.nextElementSibling.tagName !== 'HR') {
            end = end.nextElementSibling;
          }
          (end || marker).after(block);
        } else {
          anchor.after(block);
        }
      }
      if (marker) {
        if (i === 0) marker.remove();
        else marker.removeAttribute(MARKER);
      }
    }

    // 2. h1 break: keep it only if the h1 is still the opening content
    element.querySelectorAll(`hr[${H1_MARKER}]`).forEach((hr) => {
      hr.removeAttribute(H1_MARKER);
      if (!hr.nextElementSibling) hr.remove();
    });

    // 3. Heading order: no skipped levels (the source jumps h1 -> h4 for sub-sections).
    //    Each heading sits at most one level below its parent; headings that shared a level
    //    in the source share it after the fix (h1, h4, h4 -> h1, h2, h2). Text is unchanged.
    const stack = [];
    Array.from(element.querySelectorAll('h1, h2, h3, h4, h5, h6')).forEach((h) => {
      const level = Number(h.tagName[1]);
      while (stack.length && stack[stack.length - 1].source >= level) stack.pop();
      const parent = stack[stack.length - 1];
      const target = parent ? Math.min(level, parent.target + 1) : level;
      stack.push({ source: level, target });
      if (target !== level) {
        const replacement = doc.createElement(`h${target}`);
        Array.from(h.attributes).forEach((a) => replacement.setAttribute(a.name, a.value));
        while (h.firstChild) replacement.append(h.firstChild);
        h.replaceWith(replacement);
      }
    });

    // 4. Metadata block (Title from h1, Description) - once
    if (!hasMetadataBlock(element)) {
      const meeting = meetingInfo(payload);
      const meta = { Title: meeting ? meeting.title : pageTitle(element, doc) };
      const description = meeting
        ? `Agendas, minutes and meeting handouts of the ${meeting.committee} for ${meeting.year}.`
        : pageDescription(element, doc);
      if (description) meta.Description = description;
      const block = WebImporter.Blocks.getMetadataBlock(doc, meta);
      element.append(block);
    }
  }
}
