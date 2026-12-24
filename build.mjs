#!/usr/bin/env node
/**
 * Builds the static site into the repository root, which is what GitHub Pages serves.
 *   node build.mjs
 * Content comes from data/*.json, markup from src/index.html, styles from src/styles.css.
 * The output is plain HTML with no JavaScript at all.
 */
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = ROOT; // GitHub Pages serves the repository root on main

// Only the files this script owns are ever deleted, so a rebuild can never
// touch the source: build.mjs, data/, src/, public/ and tools/ stay put.
const OUTPUTS = [
  'index.html', 'styles.css', 'robots.txt', 'sitemap.xml', '.nojekyll', '_headers',
  'favicon.svg', 'fonts', 'img', 'abdelrahman-hassan-cv.pdf',
];
const readJSON = async (rel) => JSON.parse(await readFile(path.join(ROOT, rel), 'utf8'));

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const site = await readJSON('data/site.json');
const { projects = [] } = await readJSON('data/projects.json');
const template = await readFile(path.join(ROOT, 'src/index.html'), 'utf8');

const usable = (link) => Boolean(link && link.href && !link.placeholder);
const isExternal = (href) => /^https?:/i.test(href);

/* ------------------------------------------------------------------ *
 * Explorer rail
 * ------------------------------------------------------------------ */
const tree = [
  '        <a class="f on" href="#about" data-sec="about"><span class="i b" aria-hidden="true"></span>about.md</a>',
  '        <a class="f folder" href="#projects" data-sec="projects"><span class="caret" aria-hidden="true">&#9662;</span>projects</a>',
  '        <a class="f" href="#how" data-sec="how"><span class="i b" aria-hidden="true"></span>how-i-work.md</a>',
  '        <a class="f" href="#skills" data-sec="skills"><span class="i g" aria-hidden="true"></span>skills.md</a>',
  '        <a class="f" href="#training" data-sec="training"><span class="i o" aria-hidden="true"></span>training.md</a>',
  '        <a class="f" href="#soft" data-sec="soft"><span class="i b" aria-hidden="true"></span>soft-skills.md</a>',
  '        <a class="f" href="#looking" data-sec="looking"><span class="i g" aria-hidden="true"></span>looking-for.md</a>',
  '        <a class="f" href="#contact" data-sec="contact"><span class="i b" aria-hidden="true"></span>contact.md</a>',
].join('\n');

/* ------------------------------------------------------------------ *
 * Project cards
 * ------------------------------------------------------------------ */
function renderExpander(p) {
  const x = p.expander;
  if (!x) return '';

  const does = (x.does || []).map((d) => `<li>${esc(d)}</li>`).join('');
  const flow = (x.flow || []).map((f) => `<li>${esc(f)}</li>`).join('');
  const decisions = (x.decisions || [])
    .map(
      (d) => `                <li>
                  <p class="choice"><span class="k">Choice</span>${esc(d.choice)}</p>
                  <p class="alt"><span class="k">Instead of</span>${esc(d.alternative)}</p>
                  <p class="why"><span class="k">Because</span>${esc(d.reason)}</p>
                </li>`
    )
    .join('\n');

  const figures = (x.figures || [])
    .map(
      (f) => `              <figure class="shot-fig">
                <a href="${esc(f.src)}"><img src="${esc(f.src)}" alt="${esc(f.alt)}" width="${f.w || 1400}" height="${f.h || 900}" loading="lazy" decoding="async"></a>
                <figcaption>${esc(f.caption || '')}</figcaption>
              </figure>`
    )
    .join('\n');

  const diagram = x.diagram && x.diagram.length
    ? `              <figure class="diagram">
                <figcaption>${esc(x.diagram_title || 'How the pieces connect')}</figcaption>
                <ol class="dgram">
${x.diagram.map((n) => `                  <li><span class="box">${esc(n)}</span></li>`).join('\n')}
                </ol>
                <ul class="dgram-notes">
${(x.diagram_notes || []).map((n) => `                  <li>${esc(n)}</li>`).join('\n')}
                </ul>
              </figure>`
    : '';

  return `
            <details class="exp">
              <summary>${esc(x.label || 'More')}</summary>
              <div class="exp-body">
                <h4>${esc(x.does_title || 'What it does')}</h4>
                <ul>${does}</ul>
                <h4>${esc(x.flow_title || 'How a request moves')}</h4>
                <ol>${flow}</ol>
${decisions ? `                <h4>${esc(x.decisions_title || 'Three decisions')}</h4>\n                <ul class="dec">\n${decisions}\n                </ul>` : ''}
${diagram}
${figures}
              </div>
            </details>`;
}

const cards = projects
  .map((p) => {
    const done = p.status !== 'in-progress';
    const pill = `<span class="pill ${done ? 'done' : 'prog'}">${done ? 'Finished' : 'In progress'}</span>`;
    const tags = (p.tags || []).map((t) => `<li>${esc(t)}</li>`).join('');
    const link = usable(p.link)
      ? `<a class="go-link" href="${esc(p.link.href)}"${isExternal(p.link.href) ? ' rel="noopener"' : ''}>${esc(p.link.label || 'Open')}<span aria-hidden="true">&rarr;</span></a>`
      : p.note
        ? `<span class="go-none">${esc(p.note)}</span>`
        : '';
    const shot = p.screenshot
      ? `            <a class="shot-link" href="${esc(p.screenshot)}"><img class="shot" src="${esc(p.screenshot)}" alt="${esc(p.screenshot_alt || p.name + ' screenshot')}" width="1320" height="640" loading="lazy" decoding="async"></a>\n`
      : '';
    return `          <article class="card">
            <p class="path"><span class="p-dir">~/projects/${esc(p.slug)}</span><span class="p-right">${pill}<span class="br">${esc(p.branch || 'main')}</span></span></p>
${shot}            <h3>${esc(p.name)}</h3>
${p.status_label ? `            <p class="meta">${esc(p.status_label)}</p>\n` : ''}            <p class="summary">${esc(p.summary)}</p>
${p.my_part ? `            <p class="mine"><span class="mine-k">My part</span>${esc(p.my_part)}</p>\n` : ''}${tags ? `            <ul class="tags">${tags}</ul>\n` : ''}${link ? `            <p class="card-foot">${link}</p>` : ''}${renderExpander(p)}
          </article>`;
  })
  .join('\n');

/* ------------------------------------------------------------------ *
 * Practices, skills, training
 * ------------------------------------------------------------------ */
const practices = (site.practices.items || [])
  .map((it) => `          <li>\n            <h3>${esc(it.title)}</h3>\n            <p>${esc(it.detail)}</p>\n          </li>`)
  .join('\n');

const chips = (list) => (list || []).map((s) => `<li>${esc(s)}</li>`).join('');

/* A line that starts with "[" is a placeholder the owner still has to fill
   in, so it is marked on the page instead of being read as finished copy. */
function didLine(did) {
  const text = (did || '').trim();
  if (!text) return '';
  const blank = text.startsWith('[');
  return `\n            <p class="did${blank ? ' blank' : ''}">${esc(text)}</p>`;
}

function certRow(certs) {
  if (!certs || !certs.length) return '';
  const items = certs
    .map(
      (c) => `              <li>
                <a href="${esc(c.href)}"><img src="${esc(c.thumb)}" alt="${esc(c.alt)}" width="420" height="300" loading="lazy" decoding="async"><span class="cert-k">${esc(c.label || 'Certificate')}</span></a>
              </li>`
    )
    .join('\n');
  return `\n            <ul class="certs">\n${items}\n            </ul>`;
}

const credentials = (site.training.items || [])
  .map(
    (c) => `          <li>
            <span class="dates">${esc(c.dates)}</span>
            <span class="title">${esc(c.title)}</span> <span class="org">${esc(c.org)}</span>${didLine(c.did)}${certRow(c.certs)}
          </li>`
  )
  .join('\n');

const looking = (site.looking && site.looking.lines ? site.looking.lines : [])
  .map((line) => `          <li>${esc(line)}</li>`)
  .join('\n');

/* ------------------------------------------------------------------ *
 * Buttons and contact
 * ------------------------------------------------------------------ */
const cv = site.links.cv;
const email = site.links.email;
const firstProjectLink = projects.find((p) => usable(p.link));

const heroPrimary = firstProjectLink
  ? `<a class="btn" href="${esc(firstProjectLink.link.href)}"${isExternal(firstProjectLink.link.href) ? ' rel="noopener"' : ''}>${esc(site.hero.primary_button_label)}</a>`
  : `<a class="btn" href="#projects">${esc(site.hero.primary_button_label)}</a>`;

const heroSecondary = usable(cv)
  ? `<a class="btn ghost" href="${esc(cv.href)}" download>${esc(site.hero.secondary_button_label)}</a>`
  : '';

const contactRows = [
  usable(email)
    ? `            <dt>Email</dt><dd><span class="pick">${esc(email.display || email.href.replace(/^mailto:/, ''))}</span></dd>`
    : '',
  usable(site.links.github)
    ? `            <dt>GitHub</dt><dd><a href="${esc(site.links.github.href)}" rel="me noopener">${esc(site.links.github.display || site.links.github.href)}</a></dd>`
    : '',
  usable(site.links.linkedin)
    ? `            <dt>LinkedIn</dt><dd><a href="${esc(site.links.linkedin.href)}" rel="me noopener">${esc(site.links.linkedin.display || site.links.linkedin.href)}</a></dd>`
    : '',
  usable(cv)
    ? `            <dt>CV</dt><dd><a href="${esc(cv.href)}" download>${esc(cv.display || cv.label)}</a>${site.contact.cv_note ? ` <span class="note">(${esc(site.contact.cv_note)})</span>` : ''}</dd>`
    : '',
]
  .filter(Boolean)
  .join('\n');

const contactButtons = [
  usable(email) ? `<a class="btn" href="${esc(email.href)}">Email me</a>` : '',
  usable(cv) ? `<a class="btn ghost" href="${esc(cv.href)}" download>Download CV</a>` : '',
]
  .filter(Boolean)
  .join('\n          ');

/* ------------------------------------------------------------------ *
 * Assemble
 * ------------------------------------------------------------------ */
const tokens = {
  TITLE: esc(site.title),
  DESCRIPTION: esc(site.description),
  URL: esc(site.url),
  NAME: esc(site.name),
  NAME_AR: esc(site.name_arabic),
  ROLE: esc(site.role),
  STACK: esc(site.stack.join(' · ')),
  AVAILABILITY: esc(site.availability),
  HERO_BUTTONS: [heroPrimary, heroSecondary].filter(Boolean).join('\n          '),
  TREE: tree,
  PHOTO: esc(site.photo),
  PHOTO_ALT: esc(site.photo_alt),
  PROJECTS_TITLE: esc("Projects"),
  PROJECTS_INTRO: esc(site.projects_intro),
  PROJECTS: cards,
  PRACTICES_TITLE: esc(site.practices.title),
  PRACTICES_LEDE: esc(site.practices.lede),
  PRACTICES: practices,
  SKILLS_TITLE: esc(site.skills.title),
  SKILLS_LEDE: esc(site.skills.lede),
  SKILLS_STRONG_NOTE: esc(site.skills.strong_note),
  SKILLS_FAMILIAR_NOTE: esc(site.skills.familiar_note),
  SKILLS_STRONG: chips(site.skills.strong),
  SKILLS_FAMILIAR: chips(site.skills.familiar),
  SKILLS_LANGUAGES: esc(site.training.languages),
  TRAINING_TITLE: esc(site.training.title),
  TRAINING_LEDE: esc(site.training.lede),
  CREDENTIALS: credentials,
  SOFT_TITLE: esc(site.soft_skills.title),
  SOFT_SKILLS: chips(site.soft_skills.items),
  LOOKING_TITLE: esc((site.looking && site.looking.title) || 'What I am looking for'),
  LOOKING_LINES: looking,
  CONTACT_TITLE: esc(site.contact.title),
  CONTACT_SENTENCE: esc(site.contact.sentence),
  CONTACT_ROWS: contactRows,
  CONTACT_BUTTONS: contactButtons,
  LAST_UPDATED: esc(site.footer.last_updated),
};

const html = template.replace(/\{\{([A-Z_]+)\}\}/g, (whole, key) => (key in tokens ? tokens[key] : whole));
const missing = [...html.matchAll(/\{\{([A-Z_]+)\}\}/g)].map((m) => m[1]);
if (missing.length) throw new Error(`Template placeholders with no value: ${[...new Set(missing)].join(', ')}`);

/* ------------------------------------------------------------------ *
 * Write the site
 * ------------------------------------------------------------------ */
for (const out of OUTPUTS) await rm(path.join(DIST, out), { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await writeFile(path.join(DIST, 'index.html'), html, 'utf8');
await cp(path.join(ROOT, 'src/styles.css'), path.join(DIST, 'styles.css'));
await cp(path.join(ROOT, 'public'), DIST, { recursive: true });

// CV: copied in when the file is present, so the button never points at nothing.
const cvPath = usable(cv) ? path.join(ROOT, 'public', cv.href) : null;
let cvCopied = false;
if (cvPath) {
  try {
    await cp(cvPath, path.join(DIST, path.basename(cv.href)));
    cvCopied = true;
  } catch {
    cvCopied = false;
  }
}

const url = site.url.replace(/\/+$/, '');
await writeFile(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap.xml\n`, 'utf8');
await writeFile(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${url}/</loc></url>\n</urlset>\n`,
  'utf8'
);

/* ------------------------------------------------------------------ *
 * Report
 * ------------------------------------------------------------------ */
const hidden = Object.entries(site.links)
  .filter(([, l]) => l && !usable(l))
  .map(([k]) => k);
console.log(`built the site at the repository root  ${projects.length} project card(s), ${credentials ? site.training.items.length : 0} credentials`);
if (hidden.length) console.log(`links hidden on the page (empty href): ${hidden.join(', ')}`);
console.log(`cv file: ${usable(cv) ? (cvCopied ? 'copied in' : 'MISSING from public/') : 'not wired yet'}`);
