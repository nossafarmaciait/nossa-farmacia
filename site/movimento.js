/* Movimento: botão para pausar o que se mexe sozinho sem parar (o carrossel dos parceiros, os vídeos em loop, a
 * parede de papel do topo da página inicial e a rede de farmácias).
 *
 * A WCAG (2.2.2) pede que tudo o que se move sozinho durante mais de 5 segundos possa ser pausado. Cada bloco que
 * se mexe ganha um botão, e carregar em qualquer um deles pausa (ou retoma) todos os da página.
 * Com «reduzir movimento» ligado no sistema nada disto se mexe, por isso não há botões.
 * Só as páginas com carrossel ou vídeos em loop carregam este ficheiro; os estilos vêm aqui dentro, como no medicao.js.
 */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const d = document.documentElement;
  const LABELS = {
    pt: { pause: 'Pausar animações', resume: 'Retomar animações' },
    en: { pause: 'Pause animations', resume: 'Resume animations' },
    es: { pause: 'Pausar animaciones', resume: 'Reanudar animaciones' },
  };
  const labels = LABELS[d.dataset.lang] || LABELS.pt;
  const loops = [...document.querySelectorAll('video[loop]')];
  const marqueeHead = document.querySelector('.marquee') && document.querySelector('.pc-head');
  const wallHero = document.querySelector('.hero:has([data-wall])');
  const network = document.querySelector('[data-rede]');
  if (!loops.length && !marqueeHead && !wallHero && !network) return;

  const css = `.mv-btn{display:grid;place-items:center;flex:none;width:44px;height:44px;padding:0;border-radius:.625rem;border:1px solid rgba(0,34,19,.14);background:#fff;color:#00613F;cursor:pointer;transition:background-color .2s}
.mv-btn:hover{background:#E2F5EA}
.mv-btn svg{width:20px;height:20px;fill:currentColor}
.mv-btn .mv-play,.motion-paused .mv-btn .mv-pause{display:none}
.motion-paused .mv-btn .mv-play{display:block}
.mv-btn.mv-over{position:absolute;top:14px;right:14px;z-index:3;border-color:rgba(255,255,255,.45);background:rgba(0,38,25,.7);color:#fff;}
.mv-btn.mv-over:hover{background:#00613F}
.mv-btn.mv-over:focus-visible{outline:3px solid #FFB71A;outline-offset:2px}
.motion-paused .track{animation-play-state:paused}`;
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);

  const buttons = [];
  const addButton = (host, overMedia) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = overMedia ? 'mv-btn mv-over' : 'mv-btn';
    button.innerHTML = '<svg class="mv-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg><svg class="mv-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    host.append(button); buttons.push(button);
  };
  // as figuras decorativas (aria-hidden) passam a esconder só o seu conteúdo, para o botão chegar a quem usa leitor de ecrã
  const expose = box => {
    if (box.getAttribute('aria-hidden') !== 'true') return;
    box.removeAttribute('aria-hidden');
    [...box.children].forEach(child => child.setAttribute('aria-hidden', 'true'));
  };
  new Set(loops.map(video => video.parentElement)).forEach(box => { expose(box); addButton(box, true); });
  if (marqueeHead) addButton(marqueeHead, false);
  if (wallHero) addButton(wallHero, true);
  if (network) addButton(network, true);

  let paused = false;
  const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  const apply = () => {
    d.classList.toggle('motion-paused', paused);
    const label = paused ? labels.resume : labels.pause;
    buttons.forEach(button => { button.setAttribute('aria-label', label); button.title = label; });
    loops.forEach(video => {
      if (paused) video.pause();
      else if (video.getAttribute('src') && onScreen(video)) video.play().catch(() => {});
    });
  };
  // em pausa, nenhum vídeo em loop arranca (cada página liga os seus quando entram no ecrã)
  document.addEventListener('play', e => { if (paused && e.target.loop) e.target.pause(); }, true);
  buttons.forEach(button => button.addEventListener('click', () => { paused = !paused; apply(); }));
  apply();
})();
