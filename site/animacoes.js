/* Animações Rive: botões, transições entre páginas, cruz do logótipo, ícones e rede de farmácias.
 *
 * As cenas estão em rive/*.rml e são publicadas em rive/nossa.riv (ver README, «Animações Rive»). O motor é servido
 * pelo próprio site (vendor/) e só carrega depois da página.
 *
 * O site funciona sem nada disto: com «reduzir movimento» ou poupança de dados ligados, sem JavaScript, ou se um
 * ficheiro falhar, ficam os estilos normais (cor ao passar o rato, cruz e ícones em SVG, navegação imediata).
 */
(() => {
  const root = new URL('.', document.currentScript.src);
  const html = document.documentElement;
  const urlOf = path => String(new URL(path, root));
  const arriving = html.classList.contains('cortina');
  try { sessionStorage.removeItem('cortina'); } catch {}

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData || location.protocol === 'file:') {
    html.classList.remove('cortina');
    return;
  }

  const RUNTIME = 'vendor/rive-2.61.0/';
  const STATE_MACHINE = 'Principal';
  // tempo máximo à espera da cortina; inclui os 2 s do ecrã de abertura da Rive, que só o plano gratuito mostra
  const CURTAIN_LIMIT = 3500;

  const css = `.btn,.btn-more{position:relative;isolation:isolate}
.btn>canvas,.btn-more>canvas{position:absolute;inset:-1px;z-index:-1;width:calc(100% + 2px);height:calc(100% + 2px);border-radius:inherit;pointer-events:none}
.btn-ghost-dark>canvas{inset:0;width:100%;height:100%;border-radius:calc(var(--radius) - 1px)}
[data-cruz]>canvas{position:absolute;left:50%;top:50%;width:246%;height:246%;max-width:none;transform:translate(-50%,-50%);pointer-events:none}
.ico{position:relative}
.ico>canvas{position:absolute;inset:0;width:100%;height:100%}
.ico.com-rive>.icon{visibility:hidden}
.tela-cortina{position:fixed;inset:0;z-index:1001;width:100%;height:100%}`;
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);

  const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

  /* ---------- motor ---------- */
  let ready = false, loading;
  const loadFile = () => loading ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = urlOf(RUNTIME + 'rive.js');
    script.onerror = reject;
    script.onload = () => {
      rive.RuntimeLoader.setWasmUrl(urlOf(RUNTIME + 'rive.wasm'));
      rive.RuntimeLoader.setWasmFallbackUrl(urlOf(RUNTIME + 'rive_fallback.wasm'));
      const file = new rive.RiveFile({
        src: urlOf('rive/nossa.riv'),
        onLoad: () => { file.getInstance(); ready = true; resolve(file); }, // a referência mantém o ficheiro em memória
        onLoadError: reject,
      });
      file.init();
    };
    document.head.append(script);
  });

  const newCanvas = (host, className = '') => {
    const canvas = document.createElement('canvas');
    canvas.className = className; canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);
    return canvas;
  };
  const live = new Set();
  const fitToScreen = scene => scene.resizeDrawingSurfaceToCanvas(Math.min(devicePixelRatio || 1, 2));
  const play = async (artboard, canvas, { fit = 'Contain', pointer = false } = {}) => {
    const file = await loadFile();
    return new Promise((resolve, reject) => {
      const scene = new rive.Rive({
        riveFile: file, canvas, artboard, stateMachine: STATE_MACHINE, autoplay: true, autoBind: true, enableSettling: true,
        shouldDisableRiveListeners: !pointer, isTouchScrollEnabled: true, layout: new rive.Layout({ fit: rive.Fit[fit] }),
        onLoad: () => { live.add(scene); fitToScreen(scene); resolve(scene); },
        onLoadError: reject,
      });
    });
  };
  const discard = (scene, canvas) => { live.delete(scene); scene.cleanup(); canvas.remove(); };
  let resizing;
  addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => live.forEach(fitToScreen), 150); });

  const whenSeen = (element, action) => {
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { observer.disconnect(); action(); } }, { threshold: .2 });
    observer.observe(element);
  };
  const paint = document.createElement('canvas').getContext('2d');
  const argb = color => {
    paint.fillStyle = color;
    const [red, green, blue, alpha = 1] = paint.fillStyle.startsWith('#')
      ? paint.fillStyle.match(/\w\w/g).map(pair => parseInt(pair, 16))
      : paint.fillStyle.match(/[\d.]+/g).map(Number);
    return [Math.round(alpha * 255), red, green, blue];
  };
  const setColor = (scene, color) => scene.viewModelInstance.color('cor').argb(...argb(color));

  /* ---------- transições entre páginas ---------- */
  const ended = scene => new Promise(resolve => scene.viewModelInstance.trigger('fim').on(resolve));
  const arrive = async () => {
    let late = false;
    // se o motor demorar, o CSS destapa a página sozinho e a cortina já não entra
    document.body.addEventListener('animationstart', event => { if (event.animationName === 'cortina-sai') late = true; });
    const uncover = () => html.classList.remove('cortina');
    try {
      await loadFile();
      if (late) return uncover();
      const canvas = newCanvas(document.body, 'tela-cortina');
      const scene = await play('CortinaAbre', canvas, { fit: 'Cover' });
      Promise.race([ended(scene), wait(CURTAIN_LIMIT)]).then(() => discard(scene, canvas));
      requestAnimationFrame(() => requestAnimationFrame(uncover));
    } catch { uncover(); }
  };

  let leaving = null;
  const leave = href => {
    const prefetch = Object.assign(document.createElement('link'), { rel: 'prefetch', href });
    document.head.append(prefetch);
    const canvas = leaving = newCanvas(document.body, 'tela-cortina');
    const go = () => {
      try { sessionStorage.setItem('cortina', '1'); } catch {}
      location.href = href;
    };
    Promise.race([play('CortinaFecha', canvas, { fit: 'Cover' }).then(ended), wait(CURTAIN_LIMIT)]).then(go, go);
  };
  const isPageLink = link => {
    const url = new URL(link.href, location.href);
    const samePage = url.pathname === location.pathname && url.search === location.search;
    const isFile = /\.(?!html$)\w+$/.test(url.pathname);
    return url.origin === location.origin && !samePage && !isFile && !link.download && (!link.target || link.target === '_self');
  };
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!ready || leaving || html.classList.contains('motion-paused') || !isPageLink(link)) return;
    event.preventDefault();
    leave(link.href);
  });
  addEventListener('pageshow', event => { if (event.persisted) { leaving?.remove(); leaving = null; } });

  /* ---------- botões ---------- */
  // três telas chegam para todos os botões da página: mudam-se para o botão onde está o ponteiro ou o foco
  const POOL_SIZE = 3;
  const papers = [];
  const paperFor = button => {
    const current = papers.find(paper => paper.button === button);
    if (current) return current;
    if (papers.length < POOL_SIZE) {
      const paper = { canvas: newCanvas(button), active: false };
      paper.scene = play('Botao', paper.canvas, { fit: 'Fill' });
      papers.push(paper);
      return paper;
    }
    const free = papers.find(paper => !paper.active) || papers[0];
    free.button?.classList.remove('com-rive');
    papers.push(papers.splice(papers.indexOf(free), 1)[0]); // o usado há mais tempo fica primeiro
    button.append(free.canvas);
    return free;
  };
  const cover = async (button, active) => {
    const paper = active ? paperFor(button) : papers.find(candidate => candidate.button === button);
    if (!paper) return;
    const moved = paper.button !== button;
    paper.button = button; paper.active = active;
    const scene = await paper.scene;
    if (paper.button !== button) return;
    if (moved) {
      button.classList.add('com-rive');
      fitToScreen(scene);
      setColor(scene, getComputedStyle(button).getPropertyValue('--btn-sobre'));
    }
    scene.viewModelInstance.boolean('ativo').value = paper.active;
  };
  const buttonOf = event => (ready && event.target.closest?.('.btn,.btn-more')) || null;
  const crossed = event => { const button = buttonOf(event); return button && !button.contains(event.relatedTarget) ? button : null; };
  document.addEventListener('pointerover', event => { const button = crossed(event); if (button) cover(button, true); });
  document.addEventListener('pointerout', event => { const button = crossed(event); if (button && !button.matches(':focus-visible')) cover(button, false); });
  document.addEventListener('focusin', event => { const button = buttonOf(event); if (button?.matches(':focus-visible')) cover(button, true); });
  document.addEventListener('focusout', event => { const button = buttonOf(event); if (button && !button.matches(':hover')) cover(button, false); });
  document.addEventListener('pointerdown', async event => {
    const paper = papers.find(candidate => candidate.button === buttonOf(event));
    if (paper) (await paper.scene).viewModelInstance.trigger('premir').trigger();
  });

  /* ---------- a cruz do logótipo ---------- */
  const clamp = value => Math.max(-1, Math.min(1, value));
  const followers = [];
  const follow = (scene, element) => followers.push({ element, horizontal: scene.viewModelInstance.number('olharX'), vertical: scene.viewModelInstance.number('olharY') });
  let pointer;
  addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || !followers.length) return;
    if (!pointer) requestAnimationFrame(() => {
      followers.forEach(({ element, horizontal, vertical }) => {
        const box = element.getBoundingClientRect();
        if (box.bottom < 0 || box.top > innerHeight) return;
        horizontal.value = clamp((pointer.clientX - box.left - box.width / 2) / (innerWidth / 2));
        vertical.value = clamp((pointer.clientY - box.top - box.height / 2) / (innerHeight / 2));
      });
      pointer = null;
    });
    pointer = event;
  }, { passive: true });

  const mountCross = async host => {
    const scene = await play('Cruz', newCanvas(host));
    setColor(scene, getComputedStyle(host).color);
    follow(scene, host);
    host.classList.add('com-rive');
    const cross = {
      progress: scene.viewModelInstance.number('progresso'),
      celebrate: () => scene.viewModelInstance.trigger('festejar').trigger(),
    };
    host.addEventListener('pointerdown', cross.celebrate);
    return cross;
  };

  const CROSSES = {
    // o logótipo do topo: entra por CSS (cerca de 2,5 s) e só depois passa para a Rive
    async logotipo(host) { await wait(Math.max(0, 2500 - performance.now())); await mountCross(host); },
    async procura(host) { await mountCross(host); },
    async obrigado(host) {
      const cross = await mountCross(host);
      cross.progress.value = 0;
      await wait(500); cross.progress.value = 100;
      await wait(900); cross.celebrate();
    },
    // no formulário, a cruz monta-se à medida que os campos obrigatórios ficam bem preenchidos
    async formulario(host) {
      const form = host.closest('form'), cross = await mountCross(host);
      const required = [...form.elements].filter(field => field.required);
      let complete = false;
      const update = () => {
        const share = required.filter(field => field.validity.valid).length / required.length;
        cross.progress.value = share * 100;
        if (share === 1 && !complete) cross.celebrate();
        complete = share === 1;
      };
      form.addEventListener('input', update); form.addEventListener('change', update);
      update();
    },
  };

  /* ---------- ícones e rede ---------- */
  const mountIcon = async host => {
    const scene = await play(host.dataset.icone, newCanvas(host));
    const touch = () => scene.viewModelInstance.trigger('tocar').trigger();
    host.classList.add('com-rive');
    host.closest('.card').addEventListener('pointerenter', touch);
    touch();
  };

  const mountNetwork = async host => {
    const scene = await play('Rede', newCanvas(host), { pointer: true });
    follow(scene, host);
    // a rede nunca pára sozinha: só se mexe à vista e sem pausa
    let seen = true;
    const update = () => (seen && !html.classList.contains('motion-paused') ? scene.startRendering() : scene.stopRendering());
    new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; update(); }).observe(host);
    new MutationObserver(update).observe(html, { attributeFilter: ['class'] });
    update();
  };

  /* ---------- arranque ---------- */
  const mount = async () => {
    await loadFile();
    const failed = error => console.warn('Rive:', error);
    document.querySelectorAll('[data-rede]').forEach(host => { host.hidden = false; whenSeen(host, () => mountNetwork(host).catch(failed)); });
    document.querySelectorAll('[data-icone]').forEach(host => whenSeen(host, () => mountIcon(host).catch(failed)));
    document.querySelectorAll('[data-cruz]').forEach(host => whenSeen(host, () => CROSSES[host.dataset.cruz](host).catch(failed)));
  };
  const start = () => mount().catch(() => {});
  if (arriving) arrive();
  const whenIdle = self.requestIdleCallback || setTimeout;
  if (document.readyState === 'complete') whenIdle(start); else addEventListener('load', () => whenIdle(start));
})();
