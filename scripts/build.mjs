#!/usr/bin/env node
/*
 * Gera a versão publicável do site em dist/:
 *  - copia site/ tal como está (a página PT é o index.html original);
 *  - gera dist/en/index.html e dist/es/index.html a partir do i18n.js, já traduzidas, para o
 *    Google indexar cada língua no seu URL (com canonical, hreflang e og:locale próprios);
 *  - gera sitemap.xml e robots.txt para o domínio de produção;
 *  - fora do domínio de produção (ex.: site-grupodev.nossafarmacia.pt), marca tudo como noindex,
 *    para o Google não indexar a cópia de testes.
 *
 * Uso:  npm run build                 (produção: SITE_URL)
 *       DEPLOY_URL=https://… npm run build   (o endereço onde vai ser publicado, se for outro)
 *       npm run build:report          (lista também os textos sem tradução)
 *
 * Google Maps (página farmacias/): a chave e o Map ID vêm das variáveis GOOGLE_API_KEY e GOOGLE_MAP_ID,
 * lidas do .env na raiz (local, fora do git) ou do ambiente (na CI: secret GOOGLE_API_KEY e variável
 * GOOGLE_MAP_ID, passados ao docker build). O build escreve-as no HTML publicado (dist/); no código-fonte ficam vazias.
 *
 * Farmácias da rede (página farmacias/): a página lê sempre farmacias/farmacias.json, que vem do Portal
 * (GET /internal/api/v1/entities/pharmacy-directory/ com uma chave de API; a chave nunca vai para o browser):
 *  - PORTAL_API_URL e PORTAL_API_KEY (do .env ou, no GitHub, da variável e do secret): o build pede as farmácias
 *    ao Portal e grava-as em dist/farmacias/farmacias.json. Se o Portal falhar, o build falha (o site publicado
 *    fica como estava, em vez de ir com dados de exemplo ou sem farmácias);
 *  - PORTAL_PROXY=1: quem serve farmacias/farmacias.json é o servidor do site (proxy para o Portal), e o build
 *    só aponta a página para lá;
 *  - nenhuma das duas: a página usa os dados de exemplo (farmacias/farmacias-exemplo.json) e mostra o aviso.
 *
 * Formulários (pedido de reunião, proposta de parceria e candidatura): vão para o CRM do Portal (POST
 * /internal/api/v1/crm/intake/forms; a candidatura, com o CV, para /forms/with-files), sempre pelo servidor do site, que
 * acrescenta a chave. Com PORTAL_PROXY=1 o build põe no data-endpoint dos <form data-crm> /api/formularios, ou
 * /api/formularios/ficheiros nos que levam ficheiros (enctype="multipart/form-data"); sem servidor (GitHub Pages) o
 * data-endpoint fica vazio e o formulário abre o email preenchido.
 *
 * Google Analytics 4: o ID de medição (G-…) vem da variável GA_MEASUREMENT_ID (do .env ou, no GitHub, da variável
 * GA_MEASUREMENT_ID) e o build escreve-o no medicao.js publicado. Sem ID não há medição nem banner de cookies.
 *
 * Endereços antigos das páginas de serviço (REDIRECTS): o site é só ficheiros estáticos (sem 301), por isso o build
 * deixa em cada um uma página que reencaminha para a secção certa da página de tema nova (meta refresh + canonical,
 * noindex), em PT, EN e ES. As páginas com noindex (agradecimento, rascunhos legais) não entram no sitemap.
 */
import { JSDOM } from 'jsdom';
import { execSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const SITE_URL = 'https://grupo.nossafarmacia.pt/'; // domínio de produção (também no <head> do index.html)
const slash = u => (u.endsWith('/') ? u : u + '/');
const DEPLOY_URL = slash(process.env.DEPLOY_URL || SITE_URL);
const PRODUCTION = DEPLOY_URL === SITE_URL;
const REPORT = process.argv.includes('--report');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {} // .env opcional (não sobrepõe o que já vem do ambiente)
const SRC = path.join(ROOT, 'site');
const OUT = path.join(ROOT, 'dist');

const LANGS = {
  pt: { html: 'pt-PT', og: 'pt_PT', dir: '' },
  en: { html: 'en', og: 'en_GB', dir: 'en/' },
  es: { html: 'es', og: 'es_ES', dir: 'es/' },
};

/* ---------- dicionário (o mesmo ficheiro que a página carrega) ---------- */
const sandbox = { window: {} };
vm.runInNewContext(await fs.readFile(path.join(SRC, 'i18n.js'), 'utf8'), sandbox);
const DICT = sandbox.window.GNF_I18N;
const norm = v => v.replace(/\s+/g, ' ').trim();

/* ---------- tradução: a mesma regra do translate() do index.html ---------- */
function translate(doc, lang, missing) {
  const t = v => {
    const k = norm(v);
    const out = DICT[k]?.[lang];
    if (!out && k && /\p{L}/u.test(k)) missing.add(k);
    return out || v;
  };
  const NF = doc.defaultView.NodeFilter;
  const skip = 'script,style,svg,[data-i18n]';
  const w = doc.createTreeWalker(doc.body, NF.SHOW_TEXT, {
    acceptNode: n => (n.parentElement.closest(skip) ? NF.FILTER_REJECT : NF.FILTER_ACCEPT),
  });
  for (let n; (n = w.nextNode()); ) {
    const src = n.nodeValue, k = norm(src);
    if (!k) continue;
    const out = t(k);
    if (out !== k) n.nodeValue = src.match(/^\s*/)[0] + out + src.match(/\s*$/)[0];
  }
  const sel = 'optgroup[label],[alt],[aria-label],[placeholder],[title],meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[property="og:image:alt"]';
  for (const el of doc.querySelectorAll(sel)) {
    for (const a of ['alt', 'aria-label', 'placeholder', 'title', 'content', 'label']) {
      if (el.hasAttribute(a) && el.getAttribute(a)) el.setAttribute(a, t(el.getAttribute(a)));
    }
  }
  doc.title = t(doc.title);
  return t;
}

/* ---------- caminhos relativos: a página EN/ES fica um nível abaixo ---------- */
const isRelative = u => u && !/^(#|\/|[a-z][a-z0-9+.-]*:)/i.test(u.trim());
const up = (u, prefix) => (isRelative(u) ? prefix + u.trim() : u);
function rebase(doc, prefix) {
  for (const a of ['src', 'href', 'data-src', 'data-poster', 'poster']) {
    for (const el of doc.querySelectorAll(`[${a}]`)) {
      if (el.tagName === 'A' && a === 'href' && el.getAttribute('href').startsWith('#')) continue;
      if (a === 'href' && el.hasAttribute('data-local')) continue; // link para outra página do site, na mesma língua
      el.setAttribute(a, up(el.getAttribute(a), prefix));
    }
  }
  for (const a of ['srcset', 'imagesrcset']) {
    for (const el of doc.querySelectorAll(`[${a}]`)) {
      el.setAttribute(a, el.getAttribute(a).split(',').map(part => {
        const [u, ...rest] = part.trim().split(/\s+/);
        return [up(u, prefix), ...rest].join(' ');
      }).join(', '));
    }
  }
  for (const st of doc.querySelectorAll('style')) {
    st.textContent = st.textContent.replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => (isRelative(u) && !u.startsWith('data:') ? `url(${q}${prefix}${u}${q})` : m));
  }
}

/* ---------- metadados por língua ---------- */
function setMeta(doc, lang, t, page = '') {
  const L = LANGS[lang], url = SITE_URL + L.dir + page;
  const $ = s => doc.querySelector(s);
  doc.documentElement.lang = L.html;
  $('link[rel="canonical"]').href = url;
  // Open Graph: fora de produção aponta para o endereço publicado (o domínio de produção ainda serve o site antigo,
  // e as redes sociais seguem o og:url e descarregam o og:image daí)
  const shareBase = PRODUCTION ? SITE_URL : DEPLOY_URL;
  $('meta[property="og:url"]').content = shareBase + L.dir + page;
  const ogImg = $('meta[property="og:image"]');
  if (ogImg) ogImg.content = ogImg.content.replace(SITE_URL, shareBase);
  $('meta[property="og:locale"]').content = L.og;
  const alts = [...doc.querySelectorAll('meta[property="og:locale:alternate"]')];
  Object.entries(LANGS).filter(([k]) => k !== lang).forEach(([, o], i) => { if (alts[i]) alts[i].content = o.og; });
  // seletor de língua: o botão mostra a língua desta página e a ligação dela fica marcada como a atual
  $('.lang-now').textContent = lang.toUpperCase();
  for (const link of doc.querySelectorAll('a[data-lang]')) {
    if (link.dataset.lang === lang) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
  }

  const ld = $('script[type="application/ld+json"]');
  const data = JSON.parse(ld.textContent);
  for (const node of data['@graph']) {
    if (node['@type'] === 'WebPage') {
      Object.assign(node, {
        '@id': url + '#pagina', url, name: doc.title, inLanguage: L.html,
        description: $('meta[name="description"]').content,
      });
    } else if (node['@type'] === 'BreadcrumbList') {
      for (const it of node.itemListElement) {
        if (t) it.name = t(it.name);
        it.item = it.item.replace(SITE_URL, SITE_URL + L.dir);
      }
    } else {
      if (node.description && t) node.description = t(node.description);
      if (node['@type'] === 'Service' && t) node.name = t(node.name);
    }
  }
  ld.textContent = '\n' + JSON.stringify(data, null, 2) + '\n';
}

/* ---------- build ---------- */
await fs.rm(OUT, { recursive: true, force: true });
await fs.cp(SRC, OUT, { recursive: true, filter: s => !s.endsWith('.DS_Store') });

/* páginas: a principal (''), as dos temas de serviços (site/servicos/<tema>/index.html → 'servicos/<tema>/'),
   o emprego e a Completus (a página da secção, emprego/ e completus/, e uma pasta por vaga ou produto),
   o mapa das farmácias (farmacias/), as parcerias (parcerias/ e parcerias/obrigado/), o agradecimento do pedido
   de reunião (obrigado/) e as páginas legais (termos/, privacidade/, cookies/ e acessibilidade/) */
const exists = p => fs.access(path.join(SRC, p)).then(() => true, () => false);
const PAGES = [''];
for (const dir of ['servicos', 'emprego', 'completus', 'farmacias', 'parcerias', 'obrigado', 'termos', 'privacidade', 'cookies', 'acessibilidade']) {
  if (await exists(`${dir}/index.html`)) PAGES.push(`${dir}/`);
  for (const d of await fs.readdir(path.join(SRC, dir), { withFileTypes: true }).catch(() => [])) {
    if (d.isDirectory() && await exists(`${dir}/${d.name}/index.html`)) PAGES.push(`${dir}/${d.name}/`);
  }
}

const robotsMeta = PRODUCTION ? null : 'noindex, nofollow';

/* Google Maps: a chave e o Map ID entram só no HTML publicado */
const attr = v => (v || '').trim().replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const GOOGLE = { key: attr(process.env.GOOGLE_API_KEY), mapId: attr(process.env.GOOGLE_MAP_ID) };
/* Farmácias da rede: do Portal (pelo build ou pelo servidor do site) ou os dados de exemplo */
const FARMACIAS = 'farmacias/farmacias.json';
const PORTAL = { url: (process.env.PORTAL_API_URL || '').trim().replace(/\/+$/, ''), key: (process.env.PORTAL_API_KEY || '').trim() };
const PROXY = (process.env.PORTAL_PROXY || '').trim() === '1'; // o servidor do site faz de proxy para o Portal (farmácias e formulários)
let farmacias = 'exemplo', nFarmacias = 0; // exemplo | portal | proxy
if (PROXY) farmacias = 'proxy';
else if (PORTAL.url && PORTAL.key) {
  const r = await fetch(`${PORTAL.url}/internal/api/v1/entities/pharmacy-directory/`, {
    headers: { 'X-Api-Key': PORTAL.key, Accept: 'application/json' }, signal: AbortSignal.timeout(60000),
  }).catch(e => { throw new Error(`Portal (${PORTAL.url}): sem resposta ao pedir as farmácias: ${e.message}`); });
  if (!r.ok) throw new Error(`Portal (${PORTAL.url}): as farmácias responderam ${r.status} ${r.statusText}`);
  const dados = await r.json();
  if (!Array.isArray(dados.pharmacies) || !dados.pharmacies.length) throw new Error(`Portal (${PORTAL.url}): a resposta não traz farmácias`);
  await fs.writeFile(path.join(OUT, FARMACIAS), JSON.stringify(dados));
  farmacias = 'portal'; nFarmacias = dados.pharmacies.length;
} else if (PORTAL.url || PORTAL.key) throw new Error('Farmácias: falta PORTAL_API_URL ou PORTAL_API_KEY (são precisas as duas)');
if (farmacias !== 'exemplo') await fs.rm(path.join(OUT, 'farmacias/farmacias-exemplo.json'), { force: true }); // nada de dados fictícios publicados
const API_FARMACIAS = farmacias === 'exemplo' ? '' : FARMACIAS;

/* Formulários: a entrada do CRM do Portal, pelo proxy do servidor do site (sem ele, email preenchido) */
const API_FORMULARIOS = PROXY ? '/api/formularios' : '';
const endpointCrm = (m, attrs) =>
  `${attrs} data-endpoint="${API_FORMULARIOS && (attrs.includes('multipart/form-data') ? API_FORMULARIOS + '/ficheiros' : API_FORMULARIOS)}"`;

const comGoogle = html => html
  .replace('data-api=""', `data-api="${API_FARMACIAS}"`)
  .replace(/(data-crm="[\w-]+"[^>]*?) data-endpoint=""/g, endpointCrm)
  .replace('data-google-key=""', `data-google-key="${GOOGLE.key}"`)
  .replace('data-google-map-id=""', `data-google-map-id="${GOOGLE.mapId}"`);
/* Google Analytics: o ID entra só no medicao.js publicado */
const GA_ID = (process.env.GA_MEASUREMENT_ID || '').trim();
if (GA_ID && !/^G-[A-Z0-9]+$/.test(GA_ID)) throw new Error(`GA_MEASUREMENT_ID inválido: "${GA_ID}" (esperado G-XXXXXXXXXX)`);
const gaFile = path.join(OUT, 'medicao.js');
await fs.writeFile(gaFile, (await fs.readFile(gaFile, 'utf8')).replace("const GA_ID = '';", `const GA_ID = '${GA_ID}';`));

/* endereços antigos (páginas de serviço que passaram a secções das páginas de tema) → destino, relativo a servicos/ */
const REDIRECTS = {
  'servicos/analytics/': 'consultoria/#analytics',
  'servicos/marketing/': 'compras-e-vendas/#marketing-plus',
  'servicos/academia/': 'pessoas-e-saude/#academia',
  'servicos/nutricao/': 'pessoas-e-saude/#nutricao',
};
const MOVED = { pt: 'Esta página mudou para', en: 'This page has moved to', es: 'Esta página se ha trasladado a' };
for (const [from, to] of Object.entries(REDIRECTS)) {
  if (await exists(`${from}index.html`)) throw new Error(`${from} existe em site/ e também está em REDIRECTS`);
  for (const [lang, L] of Object.entries(LANGS)) {
    const rel = '../' + to, abs = SITE_URL + L.dir + 'servicos/' + to.split('#')[0];
    await fs.mkdir(path.join(OUT, L.dir, from), { recursive: true });
    await fs.writeFile(path.join(OUT, L.dir, from, 'index.html'), `<!doctype html>
<html lang="${L.html}">
<head>
<meta charset="utf-8">
<title>Grupo Nossa Farmácia</title>
<meta name="robots" content="noindex, follow">
<link rel="canonical" href="${abs}">
<meta http-equiv="refresh" content="0; url=${rel}">
<script>location.replace(${JSON.stringify(rel)}.replace('#', (location.protocol === 'file:' ? 'index.html' : '') + '#'))</script>
</head>
<body><p>${MOVED[lang]} <a href="${rel}">${abs.replace(/^https?:\/\//, '')}</a>.</p></body>
</html>
`);
  }
}

const NOINDEX = new Set(); // páginas com <meta name="robots" content="noindex…"> no código-fonte: ficam fora do sitemap
const missingAll = new Map(Object.keys(LANGS).filter(l => l !== 'pt').map(l => [l, new Set()]));

for (const page of PAGES) {
  const source = await fs.readFile(path.join(SRC, page, 'index.html'), 'utf8');
  if (/<meta name="robots" content="noindex/.test(source)) NOINDEX.add(page);
  for (const [lang, L] of Object.entries(LANGS)) {
    let html;
    if (lang === 'pt') {
      html = source; // a página PT publica-se como está no repositório
      if (robotsMeta) html = html.replace(/<meta name="robots" content="[^"]*">/, `<meta name="robots" content="${robotsMeta}">`);
      if (!PRODUCTION) html = html.replace(/(<meta property="og:(?:url|image)" content=")([^"]*)(">)/g, (m, a, u, b) => a + u.replace(SITE_URL, DEPLOY_URL) + b);
    } else {
      const dom = new JSDOM(source);
      const doc = dom.window.document;
      const t = translate(doc, lang, missingAll.get(lang));
      rebase(doc, '../'); // a página EN/ES fica um nível abaixo da PT
      doc.documentElement.dataset.lang = lang;
      doc.documentElement.dataset.root = '../' + (doc.documentElement.dataset.root || '');
      setMeta(doc, lang, t, page);
      if (robotsMeta) doc.querySelector('meta[name="robots"]').content = robotsMeta;
      html = dom.serialize();
    }
    await fs.mkdir(path.join(OUT, L.dir, page), { recursive: true });
    await fs.writeFile(path.join(OUT, L.dir, page, 'index.html'), comGoogle(html));
  }
}

/* 404: links e ícone relativos à raiz onde o site está publicado */
const p404 = path.join(OUT, '404.html');
const base = new URL(DEPLOY_URL).pathname;
await fs.writeFile(p404, (await fs.readFile(p404, 'utf8')).replace('<head>', `<head>\n<base href="${base}">`));

/* sitemap.xml */
let lastmod = (process.env.SITE_LASTMOD || '').trim() || new Date().toISOString().slice(0, 10); // sem .git (ex.: Docker)
try { lastmod = execSync('git log -1 --format=%cs -- site', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || lastmod; } catch {}
const urls = PAGES.filter(page => !NOINDEX.has(page)).map(page => {
  const alternates = Object.values(LANGS).map(o => `    <xhtml:link rel="alternate" hreflang="${o.html}" href="${SITE_URL + o.dir + page}"/>`).join('\n')
    + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL + page}"/>`;
  return Object.values(LANGS).map(o => `  <url>\n    <loc>${SITE_URL + o.dir + page}</loc>\n    <lastmod>${lastmod}</lastmod>\n${alternates}\n  </url>`).join('\n');
}).join('\n');
await fs.writeFile(path.join(OUT, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`);

/* robots.txt (só tem efeito na raiz de um domínio) */
await fs.writeFile(path.join(OUT, 'robots.txt'), PRODUCTION
  ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`
  : 'User-agent: *\nDisallow: /\n');

/* resumo */
console.log(`Build em dist/ para ${DEPLOY_URL}${PRODUCTION ? ' (produção, indexável)' : ' (não é produção: noindex)'}`);
console.log(`  ${PAGES.length} página(s) × ${Object.keys(LANGS).length} línguas: ${PAGES.map(p => '/' + p).join(', ')}`);
console.log(`  fora do sitemap (noindex): ${[...NOINDEX].map(p => '/' + p).join(', ') || 'nenhuma'}`);
console.log(`  redirecionamentos: ${Object.entries(REDIRECTS).map(([a, b]) => `/${a} → /servicos/${b}`).join(', ')}`);
if (!GA_ID) console.log('  AVISO: sem GA_MEASUREMENT_ID (no .env ou no ambiente): o site não mede visitas nem mostra o banner de cookies');
if (farmacias === 'portal') console.log(`  farmácias: ${nFarmacias} do Portal (${PORTAL.url}), em /${FARMACIAS}`);
else if (farmacias === 'proxy') console.log(`  farmácias: /${FARMACIAS} servido pelo servidor do site (PORTAL_PROXY=1, proxy para o Portal)`);
else console.log('  AVISO: sem PORTAL_API_URL e PORTAL_API_KEY (nem PORTAL_PROXY=1): a página farmacias/ mostra os dados de exemplo');
console.log(API_FORMULARIOS
  ? `  formulários: para o CRM do Portal, em ${API_FORMULARIOS} e ${API_FORMULARIOS}/ficheiros (PORTAL_PROXY=1, proxy do servidor do site)`
  : '  formulários: sem servidor (PORTAL_PROXY vazio): abrem o email preenchido para geral@nossafarmacia.pt');
if (!GOOGLE.key) console.log('  AVISO: sem GOOGLE_API_KEY (no .env ou no ambiente): a página farmacias/ mostra a lista sem o mapa');
else if (!GOOGLE.mapId) console.log('  AVISO: sem GOOGLE_MAP_ID: o mapa usa o DEMO_MAP_ID da Google (só para testes, sem o estilo do site)');
for (const [lang, missing] of missingAll) {
  console.log(`  ${lang}: ${missing.size} texto(s) sem tradução${missing.size && !REPORT ? ' (npm run build:report para os ver)' : ''}`);
  if (REPORT) for (const k of missing) console.log(`    - ${k}`);
}
