/* Páginas de serviço: menu, língua, reveal e ano. O texto já chega traduzido (o build gera /en/ e /es/). */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const d = document.documentElement;
  const ROOT = d.dataset.root || '', PAGE = d.dataset.page || '';
  const file = location.protocol === 'file:' ? 'index.html' : '';

  // a abrir do disco (file://) as pastas não abrem o index.html sozinhas
  if (file) $$('a[data-local]').forEach(a => {
    const h = a.getAttribute('href'), [p, hash] = h.split('#');
    if (!p || p.endsWith('/')) a.setAttribute('href', p + 'index.html' + (hash !== undefined ? '#' + hash : ''));
  });

  /* Nav: transparente sobre o topo escuro, sólida depois */
  const nav = $('#nav'), hero = $('.s-hero');
  const setNav = () => nav.classList.toggle('solid', scrollY > hero.offsetHeight - 90 || document.body.classList.contains('menu-open'));
  setNav(); addEventListener('scroll', setNav, { passive: true }); addEventListener('resize', setNav);
  const menuBtn = $('.menu-btn');
  const CLOSE = { pt: 'Fechar menu', en: 'Close menu', es: 'Cerrar menú' };
  const labels = [menuBtn.getAttribute('aria-label'), CLOSE[d.dataset.lang] || CLOSE.pt];
  // com o menu aberto, o resto da página fica inerte: o Tab e o leitor de ecrã não passam para trás do menu
  const behindMenu = $$('main, footer');
  const menuOpen = () => document.body.classList.contains('menu-open');
  const setMenu = open => {
    document.body.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open)); menuBtn.setAttribute('aria-label', labels[open ? 1 : 0]);
    behindMenu.forEach(el => { el.inert = open; });
    setNav();
  };
  menuBtn.addEventListener('click', () => { setMenu(!menuOpen()); if (menuOpen()) $('#sheet a')?.focus(); });
  $$('#sheet a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  matchMedia('(min-width:1321px)').addEventListener('change', () => setMenu(false)); // o menu só existe até 1320px

  /* Língua: cada língua é uma página estática; as ligações levam à mesma página na outra língua */
  $$('a[data-lang]').forEach(a => { a.href = (ROOT || './') + (a.dataset.lang === 'pt' ? '' : a.dataset.lang + '/') + PAGE + file; });
  const langBox = $('.lang'), langBtn = $('.lang-btn');
  const langOpen = () => langBtn.getAttribute('aria-expanded') === 'true';
  const setLangList = open => { langBox.classList.toggle('open', open); langBtn.setAttribute('aria-expanded', String(open)); };
  langBtn.addEventListener('click', () => setLangList(!langOpen()));
  // fecha quando o foco passa para fora (um clique no Safari não move o foco: aí o relatedTarget vem vazio e fecha o clique)
  langBox.addEventListener('focusout', e => { if (e.relatedTarget && !langBox.contains(e.relatedTarget)) setLangList(false); });

  document.addEventListener('click', e => {
    if (menuOpen() && !nav.contains(e.target)) setMenu(false);
    if (!langBox.contains(e.target)) setLangList(false);
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (langOpen()) { setLangList(false); langBtn.focus(); }
    else if (menuOpen()) { setMenu(false); menuBtn.focus(); }
    $$('.f-seal:hover,.f-seal:focus').forEach(el => { // Esc esconde a dica dos selos
      el.classList.add('tip-off');
      const on = () => { el.classList.remove('tip-off'); el.removeEventListener('mouseleave', on); el.removeEventListener('blur', on); };
      el.addEventListener('mouseleave', on); el.addEventListener('blur', on);
    });
  });

  /* Reveal */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .08 });
  $$('.rv').forEach(el => reduce ? el.classList.add('in') : io.observe(el));

  /* Vídeo em loop no topo: só depois do load, sem prefers-reduced-motion e em pausa fora do ecrã */
  const v = $('.s-hero-img video[data-src]');
  if (v && !reduce) addEventListener('load', () => {
    v.addEventListener('playing', () => v.classList.add('on'), { once: true });
    v.src = v.dataset.src;
    new IntersectionObserver(([e]) => e.isIntersecting ? v.play().catch(() => {}) : v.pause()).observe(v);
  }, { once: true });

  /* Clips das secções das páginas de tema: o poster e o vídeo só carregam perto do ecrã, e o vídeo toca só
     enquanto se vê (com prefers-reduced-motion fica só o poster) */
  $$('.t-visual video[data-src]').forEach(cv => new IntersectionObserver(([e]) => {
    if (e.isIntersecting) {
      if (cv.dataset.poster && !cv.getAttribute('poster')) cv.poster = cv.dataset.poster;
      if (reduce) return;
      if (!cv.getAttribute('src')) cv.src = cv.dataset.src;
      cv.play().catch(() => {});
    } else if (!cv.paused) cv.pause();
  }, { rootMargin: '200px 0px' }).observe(cv));

  $('#year').textContent = new Date().getFullYear();
})();
