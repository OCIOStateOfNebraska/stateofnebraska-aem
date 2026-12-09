/* eslint-disable */
/* global WebImporter */

/**
 * NECC page-scoped corrections (runs last, after necc-links.js rewrote the hrefs).
 *
 * afterTransform: per source page, replaces vague link text ("here") with descriptive text,
 * fixes links the source site points at the wrong page/document, and tells documents with the
 * same name apart. Each correction is an exact pattern on the page HTML; a correction that no
 * longer matches is reported with console.warn so a source change is noticed on re-import.
 */

const MEETINGS = (slug) => `/meetings/${slug}/`;

const CURRENT_AND_PAST = (slug) => ({
  find: /You can access current meeting documents\s*<a href="[^"]*">here<\/a>\s*or past meeting documents may be found\s*<a href="[^"]*">here<\/a>\./,
  replace: `You can access <a href="/meetings/">current meeting documents</a> or <a href="${MEETINGS(slug)}">past meeting documents</a>.`,
});

const LB746 = {
  find: /You can find more information about this bill\s*<a href="([^"]*)">here<\/a>\./,
  replace: 'You can find more information about <a href="$1">LB746 on the Nebraska Legislature website</a>.',
};

const CORRECTIONS = {
  '/committees/arcommittee.html': [CURRENT_AND_PAST('alternative-response-advisory-committee')],
  '/committees/b2icommittee.html': [
    CURRENT_AND_PAST('bridge-to-independence-advisory-committee'),
    {
      find: /An application to become a member can be found\s*<a href="([^"]*)">here\.<\/a>/,
      replace: 'Download the <a href="$1">Bridge to Independence Advisory Committee membership application</a>.',
    },
  ],
  '/committees/fcratecommittee.html': [{
    find: /Upcoming meeting details and materials can be accessed\s*<a href="\/meetings\/">here<\/a>\.\s*Past meeting materials can be found on the\s*<a href="[^"]*">past meeting documents page<\/a>\./,
    replace: `Upcoming meeting details and materials can be accessed on the <a href="/meetings/">current meeting documents page</a>. Past meeting materials can be found on the <a href="${MEETINGS('foster-care-reimbursement-rate-committee')}">past meeting documents page</a>.`,
  }],
  '/committees/juvenileservicescommittee.html': [{
    find: /You can access past meeting documents\s*<a href="[^"]*">here<\/a>\./,
    replace: `You can access <a href="${MEETINGS('juvenile-services-committee')}">past meeting documents</a>.`,
  }],
  '/committees/locsubcommittee.html': [
    {
      find: /Information on the LOC Workgroup can be found\s*<a href="([^"]*)">here<\/a>\./,
      replace: 'Information on the LOC Workgroup can be found on the <a href="$1">LOC Workgroup page</a>.',
    },
    {
      find: /Past meeting materials for the LOC Assessment Sub-Committee can be located\s*<a href="[^"]*">here<\/a>\./,
      replace: `Past meeting materials for the LOC Assessment Sub-Committee can be located on its <a href="${MEETINGS('level-of-care-assessment-subcommittee')}">meeting documents page</a>.`,
    },
  ],
  '/committees/sfacommittee.html': [LB746],
  '/taskforces/sfataskforce.html': [LB746],
  '/news/membershipopenings.html': [
    {
      find: /Applications for membership of the ([^<]+?) can be download(?:ed)?\s*<a href="([^"]*)">here<\/a>\./g,
      replace: 'Download the <a href="$2">$1 membership application</a>.',
    },
    {
      find: /A chart of the active groups of the Commission can be accessed\s*<a href="([^"]*)">here<\/a>\./,
      replace: 'A <a href="$1">chart of the active groups of the Commission</a> is available.',
    },
  ],
  // Source links the 2012 committee to the current committee page.
  '/archivedsubgroups.html': [{
    find: /<a href="\/committees\/fc-rate-committee">Foster Care Reimbursement Rate Committee \(2012\)<\/a>/,
    replace: '<a href="/committees/foster-care-rate-committee-2012">Foster Care Reimbursement Rate Committee (2012)</a>',
  }],
  '/taskforces/normalcytaskforce.html': [
    // Source links the 2022 report to the 2020-2021 report.
    {
      link: (a) => a.getAttribute('href') === '/resources/docs/2020-2021-nsfa-committee-annual-report-final.pdf'
        && /2022 Annual Report/.test(a.textContent),
      apply: (a) => a.setAttribute('href', '/resources/docs/2021-2022-nsfa-committee-annual-report-final.pdf'),
    },
    // Two reports each share a name: add the year.
    { find: /(-02-01-2017\.pdf">Grievance Subcommittee Report)(<\/a>)/, replace: '$1 (2017)$2' },
    { find: /(-11-02-2016\.pdf">Grievance Subcommittee Report)(<\/a>)/, replace: '$1 (2016)$2' },
    { find: /(trafficking-report-final-2017\.pdf">Trafficking Subcommittee Report)(<\/a>)/, replace: '$1 (2017)$2' },
    { find: /(-11-02-2016\.pdf">Trafficking Subcommittee Report)(<\/a>)/, replace: '$1 (2016)$2' },
  ],
};

function sourcePath(payload) {
  const url = payload && payload.params && payload.params.originalURL;
  try { return new URL(url).pathname.toLowerCase(); } catch (e) { return ''; }
}

export default function transform(hookName, element, payload) {
  if (hookName !== 'afterTransform') return;
  const list = CORRECTIONS[sourcePath(payload)];
  if (!list) return;
  // Normalize the source markup first so the patterns stay simple: drop <span> wrappers and
  // link attributes other than href (both are dropped from the saved page anyway), turn
  // non-breaking spaces into spaces and collapse whitespace.
  let html = element.innerHTML
    .replace(/<\/?span\b[^>]*>/gi, '')
    .replace(/<a\s[^>]*?href="([^"]*)"[^>]*>/gi, '<a href="$1">')
    .replace(/&nbsp;| /g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+<\/a>/g, '</a> ')
    .replace(/<a href="([^"]*)">\s+/g, ' <a href="$1">')
    .replace(/ +/g, ' ')
    .replace(/ ([.,;:])/g, '$1');
  list.filter((c) => c.find).forEach(({ find, replace }) => {
    const next = html.replace(find, replace);
    if (next === html) {
      const i = html.search(/>\s*here\.?\s*<\/a>/i);
      console.warn(`[necc-page-corrections] no match on ${sourcePath(payload)}: ${find} | near: ${JSON.stringify(html.slice(Math.max(0, i - 160), i + 20))}`);
    }
    html = next;
  });
  element.innerHTML = html;
  // Link-level corrections (matched on the link's href and text rather than the markup).
  list.filter((c) => c.link).forEach(({ link, apply }) => {
    const matches = Array.from(element.querySelectorAll('a')).filter(link);
    if (!matches.length) console.warn(`[necc-page-corrections] no link match on ${sourcePath(payload)}: ${link}`);
    matches.forEach(apply);
  });
}
