/* Medição: Google Analytics 4, só depois de o visitante aceitar (banner de cookies).
 *
 * O ID de medição (G-…) não está no código: o build escreve-o em GA_ID a partir da variável GA_MEASUREMENT_ID
 * (do .env na raiz, em local, ou da variável do GitHub). Com o ID vazio não há medição nem banner.
 * A escolha fica guardada no browser (localStorage "gnf-cookies": "aceite" ou "recusado"). Um botão com
 * data-cookies (na página cookies/) volta a mostrar o banner para mudar a escolha.
 *
 * Eventos: um clique num elemento com data-track="nome" envia o evento "nome"; os formulários enviam
 * generate_lead (envio online) ou form_mailto (abriu o email) através de window.gnfTrack (formulario.js).
 * As páginas de agradecimento (obrigado/ e parcerias/obrigado/) servem de conversão no GA4.
 */
(() => {
  const GA_ID = '';
  const KEY = 'gnf-cookies';
  const d = document.documentElement, lang = d.dataset.lang || 'pt', ROOT = d.dataset.root || '';
  const T = {
    pt: { txt: 'Usamos cookies de medição (Google Analytics) para perceber como o site é usado e melhorar a informação que damos às farmácias. Só os ativamos se aceitar.', ok: 'Aceitar', no: 'Recusar', more: 'Saber mais', label: 'Cookies' },
    en: { txt: 'We use measurement cookies (Google Analytics) to understand how the site is used and improve the information we give pharmacies. We only turn them on if you accept.', ok: 'Accept', no: 'Decline', more: 'Learn more', label: 'Cookies' },
    es: { txt: 'Usamos cookies de medición (Google Analytics) para entender cómo se usa el sitio y mejorar la información que damos a las farmacias. Solo las activamos si las acepta.', ok: 'Aceptar', no: 'Rechazar', more: 'Más información', label: 'Cookies' },
  }[lang] || {};

  let on = false;
  window.dataLayer = window.dataLayer || [];
  const gtag = function () { window.dataLayer.push(arguments); };
  window.gnfTrack = (name, params = {}) => { if (on) gtag('event', name, params); };

  const get = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const set = v => { try { localStorage.setItem(KEY, v); } catch {} };

  const start = () => {
    if (on || !GA_ID) return;
    on = true;
    const s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
    document.head.append(s);
    gtag('js', new Date());
    gtag('config', GA_ID);
  };
  // retirar o consentimento: apaga os cookies do GA e recarrega (o GA deixa de ser carregado)
  const stop = () => {
    for (const c of document.cookie.split(';')) {
      const n = c.split('=')[0].trim();
      if (!/^_ga/.test(n)) continue;
      const host = location.hostname.split('.');
      for (let i = 0; i < host.length - 1; i++) document.cookie = `${n}=; Max-Age=0; path=/; domain=.${host.slice(i).join('.')}`;
      document.cookie = `${n}=; Max-Age=0; path=/`;
    }
    if (on) location.reload();
  };

  /* banner */
  let box = null;
  const css = `.ck{position:fixed;z-index:90;left:16px;right:16px;bottom:16px;max-width:560px;margin-left:auto;padding:20px 22px;border-radius:20px;background:#fff;color:#0E1E1A;box-shadow:0 24px 60px -20px rgba(11,39,32,.45),0 0 0 1px rgba(14,30,26,.08);font:15px/1.5 "Hanken Grotesk",system-ui,sans-serif}
.ck p{margin:0;color:#3C4D49}.ck a{color:#00624A;font-weight:600}
.ck-a{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.ck button{flex:1 1 140px;min-height:46px;padding:0 20px;border-radius:999px;border:1px solid #00624A;background:#00624A;color:#fff;font:600 15px/1 "Hanken Grotesk",system-ui,sans-serif;cursor:pointer}
.ck button:hover{background:#00503C}.ck button:focus-visible{outline:3px solid #009B77;outline-offset:3px}`;
  const show = () => {
    if (box) { box.hidden = false; return; }
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    box = document.createElement('div');
    box.className = 'ck'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', T.label);
    const more = ROOT + (lang === 'pt' ? '' : lang + '/') + 'cookies/' + (location.protocol === 'file:' ? 'index.html' : '');
    box.innerHTML = `<p>${T.txt} <a href="${more}">${T.more}</a></p><div class="ck-a"><button type="button" data-v="aceite">${T.ok}</button><button type="button" data-v="recusado">${T.no}</button></div>`;
    box.addEventListener('click', e => {
      const v = e.target.closest('button')?.dataset.v; if (!v) return;
      set(v); box.hidden = true;
      if (v === 'aceite') start(); else stop();
    });
    document.body.append(box);
  };

  const choice = get();
  if (choice === 'aceite') start();
  else if (!choice && GA_ID) show();
  document.addEventListener('click', e => {
    if (e.target.closest('[data-cookies]')) { show(); box.querySelector('button')?.focus(); return; }
    const el = e.target.closest('[data-track]');
    if (el) window.gnfTrack(el.dataset.track, { link_text: el.textContent.trim().slice(0, 100), link_url: el.href || '' });
  });
})();
