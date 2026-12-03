#!/usr/bin/env node
// Génère le site statique dans dist/ : index.html (FR), en/index.html (EN), 404, sitemap, robots.
// Usage : node build.mjs            → génère dist/
//         node build.mjs --serve    → génère puis sert dist/ sur http://localhost:4173 (autre port : variable PORT)
// Aucune dépendance : Node 18+ suffit.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const site = JSON.parse(read('data/site.json'));
const BASE = site.baseUrl.replace(/\/$/, '');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const hash = (p) => crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, p))).digest('hex').slice(0, 8);

/* ---------- icônes : <ion-icon name="x"> devient un SVG en ligne ---------- */

const iconCache = new Map();
function icon(name, cls = '') {
  if (!iconCache.has(name)) {
    const svg = read(`assets/icons/${name}.svg`)
      .replace(/<title>[\s\S]*?<\/title>/, '')
      .replace('<svg ', '<svg aria-hidden="true" focusable="false" ')
      .trim();
    iconCache.set(name, svg);
  }
  return `<ion-icon${cls ? ` class="${cls}"` : ''}>${iconCache.get(name)}</ion-icon>`;
}
const inlineIcons = (html) =>
  html.replace(/<ion-icon name="([a-z0-9-]+)"(?: class="([^"]*)")?><\/ion-icon>/g, (_, n, c) => icon(n, c));

/* ---------- traduction du modèle ---------- */

function localize(html, lang, vars) {
  // blocs conditionnels : <!-- @if cle --> ... <!-- @endif -->
  html = html.replace(/<!-- @if (\w+) -->([\s\S]*?)<!-- @endif -->/g, (_, k, body) => (vars[k] ? body : ''));
  // <balise data-en="English">Français</balise>
  html = html.replace(
    /<([a-zA-Z0-9]+)((?:\s[^<>]*?)?)\sdata-en="([^"]*)"([^<>]*)>([^<]*)<\/\1>/g,
    (_, tag, before, en, after, fr) => `<${tag}${before}${after}>${lang === 'en' ? en : fr}</${tag}>`,
  );
  // {{Français||English}}
  html = html.replace(
    /\{\{((?:(?!\{\{|\}\}|\|\|)[\s\S])*)\|\|((?:(?!\{\{|\}\}|\|\|)[\s\S])*)\}\}/g,
    (_, fr, en) => (lang === 'en' ? en : fr),
  );
  // {{$variable}}
  html = html.replace(/\{\{\$(\w+)\}\}/g, (_, k) => {
    if (!(k in vars)) throw new Error(`Variable inconnue dans le modèle : ${k}`);
    return vars[k];
  });
  return html;
}

/* ---------- sections générées depuis data/site.json ---------- */

const tagLabel = (t, lang) => (lang === 'en' && site.tagsEn && site.tagsEn[t]) || t;

function renderTech() {
  const list = (hidden) => `            <ul class="tech-list"${hidden ? ' aria-hidden="true"' : ''}>
${site.tech.map((t) => `              <li class="tech-item"><img src="./assets/images/tech/${t.icon}.svg" alt="" width="28" height="28" loading="lazy"><span>${esc(t.name)}</span></li>`).join('\n')}
            </ul>`;
  return `          <div class="tech-marquee">\n${list(false)}\n${list(true)}\n          </div>`;
}

function clientLogo(slug) {
  for (const ext of ['svg', 'webp', 'png', 'jpg', 'jpeg']) {
    if (fs.existsSync(path.join(ROOT, 'assets/images/clients', `${slug}.${ext}`))) return `${slug}.${ext}`;
  }
  return null;
}

function renderClients(lang) {
  return site.clientGroups.map((g) => `          <div class="ref-group">
            <h4 class="h5">${esc(g[lang])}</h4>
            <ul class="client-list">
${g.clients.map((c) => {
    const name = esc((lang === 'en' && c.nameEn) || c.name);
    const file = c.logo && clientLogo(c.logo);
    return file
      ? `              <li class="client-item"><img src="./assets/images/clients/${file}" alt="${name}" title="${name}" height="40" loading="lazy"></li>`
      : `              <li class="client-item client-text">${name}</li>`;
  }).join('\n')}
            </ul>
          </div>`).join('\n');
}

function renderProjects(lang) {
  const L = lang === 'en'
    ? { client: 'Client', context: 'Context', role: 'My role', solution: 'Solution', result: 'Result', visit: 'Visit the site', details: 'View details' }
    : { client: 'Client', context: 'Contexte', role: 'Mon rôle', solution: 'Solution', result: 'Résultat', visit: 'Voir le site', details: 'Voir le détail' };

  const items = site.projects.map((p) => {
    const t = p[lang];
    const cat = site.categories[p.category];
    const isShot = !p.image.startsWith('logos/');
    const [w, h] = isShot ? [800, 500] : [640, 400];
    const tags = p.tags.map((x) => tagLabel(x, lang));
    const search = plain([p.fr.title, p.en.title, p.client, cat.fr, cat.en, ...p.tags, ...p.tags.map((x) => tagLabel(x, 'en'))].join(' '));
    const tagBtns = tags.map((x) => `<li><button type="button" class="tag-btn" data-tag="${esc(x)}">${esc(x)}</button></li>`).join('');
    const row = (label, text) => `<div><dt>${label}</dt><dd>${esc(text)}</dd></div>`;
    return `            <li class="project-item active" data-filter-item data-category-key="${p.category}" data-search="${esc(search)}">
              <a href="#portfolio/${p.slug}" data-project="${p.slug}" aria-label="${esc(t.title)} — ${L.details}">
                <figure class="project-img${isShot ? '' : ' project-img-logo'}">
                  <div class="project-item-icon-box">${icon('eye-outline')}</div>
                  <img src="./assets/images/${p.image}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async">
                </figure>
                <h3 class="project-title">${esc(t.title)}</h3>
                <p class="project-category">${esc(cat[lang])}</p>
              </a>
              <ul class="project-tags">${tagBtns}</ul>
              <div class="project-detail" hidden>
                <figure class="pm-img${isShot ? '' : ' project-img-logo'}"><img src="./assets/images/${p.image}" alt="" width="${w}" height="${h}" loading="lazy"></figure>
                <p class="pm-category">${esc(cat[lang])}</p>
                <h3 class="h3 pm-title">${esc(t.title)}</h3>
                <p class="pm-client"><strong>${L.client} :</strong> ${esc(p.client)}</p>
                <dl class="pm-body">${row(L.context, t.context)}${row(L.role, t.role)}${row(L.solution, t.solution)}${row(L.result, t.result)}</dl>
                <ul class="project-tags">${tags.map((x) => `<li><span class="tag-btn">${esc(x)}</span></li>`).join('')}</ul>${p.url ? `
                <a class="cv-btn pm-link" href="${esc(p.url)}" target="_blank" rel="noopener">${icon('open-outline')}<span>${L.visit}</span></a>` : ''}
              </div>
            </li>`;
  });
  return `          <ul class="project-list">\n\n${items.join('\n\n')}\n\n          </ul>`;
}

/* ---------- <head> : SEO, partage, données structurées ---------- */

function renderHead(lang, v) {
  const seo = site.seo[lang];
  const url = lang === 'en' ? `${BASE}/en/` : `${BASE}/`;
  const c = site.contact;
  const sameAs = [c.github, c.linkedin, c.facebook].filter(Boolean);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url,
    name: seo.title,
    inLanguage: lang,
    mainEntity: {
      '@type': 'Person',
      '@id': `${BASE}/#person`,
      name: site.fullName,
      alternateName: [site.name, 'Landry Kabore'],
      givenName: 'Pawendtaore Landry',
      familyName: 'KABORE',
      jobTitle: seo.jobTitle,
      description: seo.description,
      url: `${BASE}/`,
      image: `${BASE}/assets/images/avatar-512.jpg`,
      email: `mailto:${c.email}`,
      telephone: c.phone,
      address: { '@type': 'PostalAddress', addressLocality: 'Ouagadougou', addressCountry: 'BF' },
      knowsLanguage: ['fr', 'en'],
      knowsAbout: ['Odoo', 'ERP', 'SharePoint Online', 'Microsoft 365', 'Web hosting', 'WHMCS', 'React', 'Next.js', 'Node.js', 'PHP', 'Laravel', 'Python', 'Django', 'PostgreSQL', 'Docker'],
      alumniOf: { '@type': 'CollegeOrUniversity', name: 'Lovely Professional University' },
      worksFor: [
        { '@type': 'Organization', name: 'Digital Station', url: 'https://www.digitalstation.bf' },
        { '@type': 'Organization', name: 'IKA Solution', url: 'https://ikasolution.bf' },
      ],
      sameAs,
    },
  };
  const bots = 'bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|linkedin|lighthouse|headless';
  const boot = `(function(){var d=document.documentElement;d.classList.add("js");try{var s=localStorage,t=s.getItem("portfolio-theme");if(t==="light"||t==="dark")d.dataset.theme=t;${lang === 'fr' ? `var l=s.getItem("portfolio-lang");if(!l&&!/${bots}/i.test(navigator.userAgent)){l=(navigator.language||"fr").toLowerCase().indexOf("fr")===0?"fr":"en"}if(l==="en"){location.replace("${v.enUrl}"+location.hash)}` : ''}}catch(e){}})();`;

  return `  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(seo.title)}</title>
  <meta name="description" content="${esc(seo.description)}">
  <meta name="author" content="${esc(site.fullName)}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="fr" href="${BASE}/">
  <link rel="alternate" hreflang="en" href="${BASE}/en/">
  <link rel="alternate" hreflang="x-default" href="${BASE}/">

  <meta property="og:type" content="profile">
  <meta property="og:site_name" content="${esc(site.name)}">
  <meta property="og:title" content="${esc(seo.title)}">
  <meta property="og:description" content="${esc(seo.description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${BASE}/assets/images/og-image.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(site.name)} — ${esc(seo.jobTitle)}">
  <meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'fr_FR'}">
  <meta property="og:locale:alternate" content="${lang === 'en' ? 'fr_FR' : 'en_US'}">
  <meta property="profile:first_name" content="Landry">
  <meta property="profile:last_name" content="Kabore">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(seo.title)}">
  <meta name="twitter:description" content="${esc(seo.description)}">
  <meta name="twitter:image" content="${BASE}/assets/images/og-image.jpg">

  <meta name="theme-color" content="#1e1e1f">
  <meta name="color-scheme" content="dark light">
  <link rel="icon" href="./assets/images/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="./assets/images/favicon-32.png">
  <link rel="apple-touch-icon" href="./assets/images/apple-touch-icon.png">

  <script>${boot}</script>
  <link rel="preload" href="./assets/fonts/poppins-400.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="./assets/fonts/poppins-500.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="./assets/css/style.css${v.cssv}">

  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}

/* ---------- assemblage ---------- */

function buildPage(lang) {
  const root = lang === 'en' ? '../' : './';
  const c = site.contact;
  const vars = {
    frUrl: root,
    enUrl: `${root}en/`,
    email: c.email,
    phone: c.phone,
    phoneDisplay: c.phoneDisplay,
    whatsapp: c.whatsapp,
    facebook: c.facebook,
    github: c.github,
    linkedin: c.linkedin,
    jsv: `?v=${hash('assets/js/script.js')}`,
    cssv: `?v=${hash('assets/css/style.css')}`,
  };
  let html = read('src/index.html');
  html = localize(html, lang, vars);
  html = html
    .replace('<!-- @head -->', renderHead(lang, vars))
    .replace('<!-- @tech -->', renderTech())
    .replace('<!-- @clients -->', renderClients(lang))
    .replace('<!-- @projects -->', renderProjects(lang));
  html = inlineIcons(html).replaceAll('./assets/', `${root}assets/`);
  check(html, `index (${lang})`);
  return html;
}

function check(html, label) {
  for (const [re, what] of [
    [/data-en=/, 'attribut data-en non traduit'],
    [/\{\{/, 'jeton {{…}} non remplacé'],
    [/<!-- @/, 'marqueur <!-- @… --> non remplacé'],
    [/<ion-icon name=/, 'icône non intégrée'],
  ]) {
    const m = html.match(re);
    if (m) throw new Error(`${label} : ${what} près de « ${html.slice(Math.max(0, m.index - 60), m.index + 80).replace(/\s+/g, ' ')} »`);
  }
}

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'en'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true });

  fs.writeFileSync(path.join(DIST, 'index.html'), buildPage('fr'));
  fs.writeFileSync(path.join(DIST, 'en', 'index.html'), buildPage('en'));

  const notFound = inlineIcons(read('src/404.html'))
    .replaceAll('{{$cssv}}', `?v=${hash('assets/css/style.css')}`)
    .replaceAll('./assets/', '/assets/');
  check(notFound, '404');
  fs.writeFileSync(path.join(DIST, '404.html'), notFound);

  const today = new Date().toISOString().slice(0, 10);
  const alt = `<xhtml:link rel="alternate" hreflang="fr" href="${BASE}/"/><xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/"/><xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/"/>`;
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url><loc>${BASE}/</loc><lastmod>${today}</lastmod>${alt}</url>
  <url><loc>${BASE}/en/</loc><lastmod>${today}</lastmod>${alt}</url>
</urlset>
`);
  fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`);
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
  console.log(`Site généré dans dist/ (${site.projects.length} projets, FR + EN).`);
}

function serve(port = Number(process.env.PORT) || 4173) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.xml': 'application/xml', '.txt': 'text/plain' };
  http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    let file = path.join(DIST, path.normalize(p));
    let status = 200;
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { file = path.join(DIST, '404.html'); status = 404; }
    res.writeHead(status, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  }).listen(port, '127.0.0.1', () => console.log(`Aperçu : http://localhost:${port}/  (Ctrl+C pour arrêter)`));
}

build();
if (process.argv.includes('--serve')) serve();
