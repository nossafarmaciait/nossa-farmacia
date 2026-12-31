/**
 * Topo da página inicial: fotografias do Grupo impressas numa parede de peças de papel (a mesma da página da Academia).
 *
 * As fotografias mudam sozinhas, em onda, a cada PHOTO_DURATION.
 * À passagem do ponteiro, as peças por perto viram-se por momentos e deixam ver a fotografia seguinte.
 * O botão do movimento.js (classe motion-paused) pára a mudança de fotografias.
 */
(() => {
  "use strict";

  const hero = document.querySelector(".hero");
  const root = document.documentElement;
  const assetsRoot = root.dataset.root || "";

  /**
   * tallFocus: ponto da fotografia (0 a 1) que se vê em ecrãs ao alto, onde só cabe uma faixa dela.
   * wideZoom e wideFocus: ampliação e enquadramento em ecrãs largos, para as pessoas não ficarem atrás do texto.
   */
  const PHOTOS = [
    { name: "equipa", tallFocus: 0.5, wideZoom: 1, wideFocus: 0.5 },
    { name: "nutricao", tallFocus: 0.12, wideZoom: 1, wideFocus: 0.5 },
    { name: "linear", tallFocus: 0.65, wideZoom: 1.2, wideFocus: 0 },
    { name: "consultor", tallFocus: 0.45, wideZoom: 1.25, wideFocus: 1 },
    { name: "balcao", tallFocus: 0.45, wideZoom: 1, wideFocus: 0.5 },
  ];
  const PHOTO_VERTICAL_FOCUS = 0.2;

  const PAPER_COLOR = "#00573a";
  const SLOT_COLOR = "#002d1c";
  const BRUSHED_SHADES = ["rgba(0, 201, 141, 0.5)", "rgba(0, 153, 101, 0.6)", "rgba(182, 246, 210, 0.35)"];

  const TILES_ON_SHORT_SIDE = { wide: 7, tall: 5 };
  const TURN_DURATION = 760;
  const WAVE_DELAY_PER_TILE = 85;
  const PHOTO_DURATION = 6500;
  const BRUSH_RADIUS = 1.15;
  const BRUSH_HOLD = 620;
  const POINTER_FOLLOW = 0.14;
  const DRIFT_FOLLOW = 0.06;
  const CAMERA_DISTANCE = 3.2;
  const FACET_SIZE = 3;
  const FACET_CONTRAST = 0.16;

  const CORNER_POINTS = {
    tl: [[0, 0], [1, 0], [0, 1]],
    tr: [[0, 0], [1, 0], [1, 1]],
    bl: [[0, 0], [1, 1], [0, 1]],
    br: [[1, 0], [1, 1], [0, 1]],
  };
  const OPPOSITE_CORNER = { tl: "br", tr: "bl", bl: "tr", br: "tl" };
  const SQUARE_POINTS = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const CORNERS = Object.keys(CORNER_POINTS);

  /** Recortes de papel que sobem devagar: posição, tamanho (rem), duração e avanço (s) e cor. */
  const SCRAPS = [
    { left: "6%", size: 0.625, duration: 24, elapsed: 3, color: "var(--emerald-bright)" },
    { left: "17%", size: 0.375, duration: 19, elapsed: 11, color: "var(--mint)" },
    { left: "27%", size: 0.5, duration: 27, elapsed: 20, color: "var(--amber)" },
    { left: "39%", size: 0.3125, duration: 21, elapsed: 7, color: "var(--emerald-bright)" },
    { left: "58%", size: 0.375, duration: 26, elapsed: 13, color: "var(--mint)" },
    { left: "72%", size: 0.5, duration: 28, elapsed: 22, color: "var(--amber)" },
    { left: "83%", size: 0.4375, duration: 22, elapsed: 9, color: "var(--emerald-bright)" },
    { left: "94%", size: 0.5625, duration: 30, elapsed: 14, color: "var(--mint)" },
  ];

  const canvas = hero.querySelector("[data-wall]");
  const context = canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, isActive: false };
  const drift = { x: 0, y: 0 };

  let layout;
  let tiles = [];
  let currentPhoto = PHOTOS[0];
  let nextPhotoAt = 0;
  let isOnScreen = true;
  let frameRequest = 0;
  let needsDrawing = true;

  /** Valor estável entre 0 e 1 para cada posição, para que o papel seja irregular mas não mude a cada desenho. */
  function positionNoise(column, row, salt = 0) {
    const wave = Math.sin(column * 127.1 + row * 311.7 + salt * 74.7) * 43758.5453;
    return wave - Math.floor(wave);
  }

  function pick(options, column, row, salt) {
    return options[Math.floor(positionNoise(column, row, salt) * options.length)];
  }

  function easeInOut(progress) {
    return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
  }

  function isPaused() {
    return reducedMotion.matches || root.classList.contains("motion-paused");
  }

  /* ---------- Medidas ---------- */

  function measureLayout() {
    const width = hero.clientWidth;
    const height = hero.clientHeight;
    const isWide = width > height;
    const shortSideTiles = isWide ? TILES_ON_SHORT_SIDE.wide : TILES_ON_SHORT_SIDE.tall;
    const columns = Math.round(width / (Math.min(width, height) / shortSideTiles));
    const tileSize = width / columns;
    return {
      width,
      height,
      isWide,
      columns,
      rows: Math.ceil(height / tileSize),
      tileSize,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    };
  }

  function distanceInTiles(tile, x, y) {
    return Math.hypot(tile.column + 0.5 - x / layout.tileSize, tile.row + 0.5 - y / layout.tileSize);
  }

  /* ---------- Fotografias ---------- */

  function isLoaded(photo) {
    return Boolean(photo.image?.complete && photo.image.naturalWidth);
  }

  function photoAfter(photo) {
    const position = PHOTOS.indexOf(photo);
    const following = [...PHOTOS.slice(position + 1), ...PHOTOS.slice(0, position + 1)];
    return following.find(isLoaded) ?? photo;
  }

  function loadPhoto(photo) {
    photo.image = new Image();
    photo.image.src = `${assetsRoot}img/parede/${photo.name}.webp`;
    return photo.image.decode().catch(() => {});
  }

  /** Parte da fotografia que cabe numa peça, como se a fotografia cobrisse a parede inteira. */
  function photoSlice(photo, { column, row }) {
    const { width, height, tileSize, isWide } = layout;
    const { naturalWidth, naturalHeight } = photo.image;
    const zoom = isWide ? photo.wideZoom : 1;
    const focus = isWide ? photo.wideFocus : photo.tallFocus;
    const scale = Math.max(width / naturalWidth, height / naturalHeight) * zoom;
    const left = (naturalWidth - width / scale) * focus;
    const top = (naturalHeight - height / scale) * PHOTO_VERTICAL_FOCUS;
    const side = tileSize / scale;
    return { left: left + column * side, top: top + row * side, side };
  }

  /* ---------- Estado da parede ---------- */

  /** A parede é uma folha com grandes dobras. Cada peça tem dois tons, separados pela diagonal. */
  function paperFold(column, row) {
    const facetColumn = Math.floor(column / FACET_SIZE);
    const facetRow = Math.floor(row / FACET_SIZE);
    const localColumn = column % FACET_SIZE;
    const localRow = row % FACET_SIZE;
    const fallsRight = positionNoise(facetColumn, facetRow, 3) > 0.5;
    const distanceFromFold = fallsRight ? localColumn - localRow : localColumn + localRow - (FACET_SIZE - 1);
    const toneAfter = (positionNoise(facetColumn, facetRow, 4) - 0.5) * FACET_CONTRAST;
    const toneBefore = (positionNoise(facetColumn, facetRow, 5) - 0.5) * FACET_CONTRAST;
    return {
      corner: fallsRight ? "tr" : "br",
      cornerTone: distanceFromFold >= 0 ? toneAfter : toneBefore,
      baseTone: distanceFromFold > 0 ? toneAfter : toneBefore,
    };
  }

  function createTile(column, row) {
    return {
      column,
      row,
      fold: paperFold(column, row),
      brushedShade: pick(BRUSHED_SHADES, column, row, 1),
      brushedCorner: pick(CORNERS, column, row, 2),
      restingPhoto: currentPhoto,
      shownFace: { photo: currentPhoto, isBrushed: false },
      nextFace: null,
      turnStartedAt: 0,
      turnsSideways: true,
      brushedUntil: 0,
      photoChangesAt: Infinity,
    };
  }

  function buildWall() {
    layout = measureLayout();
    canvas.width = Math.round(layout.width * layout.pixelRatio);
    canvas.height = Math.round(layout.height * layout.pixelRatio);
    tiles = Array.from({ length: layout.rows * layout.columns }, (_, index) =>
      createTile(index % layout.columns, Math.floor(index / layout.columns)),
    );
    needsDrawing = true;
  }

  function showNextPhoto({ x, y }) {
    const now = performance.now();
    currentPhoto = photoAfter(currentPhoto);
    for (const tile of tiles) {
      tile.photoChangesAt = now + distanceInTiles(tile, x, y) * WAVE_DELAY_PER_TILE;
      tile.brushedUntil = 0;
    }
    nextPhotoAt = now + PHOTO_DURATION;
  }

  function waveOrigin() {
    return pointer.isActive ? pointer : { x: 0, y: layout.height };
  }

  function followPointer() {
    pointer.x += (pointer.targetX - pointer.x) * POINTER_FOLLOW;
    pointer.y += (pointer.targetY - pointer.y) * POINTER_FOLLOW;
  }

  /** A tira do título e o canto de papel deslizam ligeiramente com o ponteiro. */
  function driftPaper() {
    const wantedX = pointer.isActive ? pointer.targetX / layout.width - 0.5 : 0;
    const wantedY = pointer.isActive ? pointer.targetY / layout.height - 0.5 : 0;
    if (Math.hypot(wantedX - drift.x, wantedY - drift.y) < 0.0005) return;
    drift.x += (wantedX - drift.x) * DRIFT_FOLLOW;
    drift.y += (wantedY - drift.y) * DRIFT_FOLLOW;
    hero.style.setProperty("--drift-x", drift.x.toFixed(4));
    hero.style.setProperty("--drift-y", drift.y.toFixed(4));
  }

  function brushTiles(now) {
    if (!pointer.isActive) return;
    const movesSideways = Math.abs(pointer.targetX - pointer.x) >= Math.abs(pointer.targetY - pointer.y);
    for (const tile of tiles) {
      if (distanceInTiles(tile, pointer.x, pointer.y) > BRUSH_RADIUS) continue;
      if (!tile.nextFace) tile.turnsSideways = movesSideways;
      tile.brushedUntil = now + BRUSH_HOLD;
    }
  }

  function changePhotoWhenDue(tile, now) {
    if (now < tile.photoChangesAt) return;
    tile.restingPhoto = currentPhoto;
    tile.photoChangesAt = Infinity;
  }

  function finishTurn(tile, now) {
    if (!tile.nextFace || now - tile.turnStartedAt < TURN_DURATION) return;
    tile.shownFace = tile.nextFace;
    tile.nextFace = null;
    needsDrawing = true;
  }

  function wantedFace(tile, now) {
    return now < tile.brushedUntil
      ? { photo: photoAfter(tile.restingPhoto), isBrushed: true }
      : { photo: tile.restingPhoto, isBrushed: false };
  }

  function startTurn(tile, now) {
    if (tile.nextFace) return;
    const face = wantedFace(tile, now);
    if (face.photo === tile.shownFace.photo && face.isBrushed === tile.shownFace.isBrushed) return;
    tile.nextFace = face;
    tile.turnStartedAt = now;
    needsDrawing = true;
  }

  function updateTiles(now) {
    for (const tile of tiles) {
      changePhotoWhenDue(tile, now);
      finishTurn(tile, now);
      startTurn(tile, now);
    }
  }

  /* ---------- Desenho ---------- */

  function tracePath(points, project) {
    context.beginPath();
    for (const [horizontal, vertical] of points) context.lineTo(...project(horizontal, vertical));
    context.closePath();
  }

  function fillPart(points, project, fillStyle) {
    tracePath(points, project);
    context.fillStyle = fillStyle;
    context.fill();
  }

  function toneOverlay(tone) {
    return tone > 0 ? `rgba(255, 255, 255, ${tone})` : `rgba(0, 20, 12, ${-tone * 2.4})`;
  }

  function paintPhoto(photo, tile, project) {
    if (!isLoaded(photo)) return;
    const { left, top, side } = photoSlice(photo, tile);
    const [leftX, leftY] = project(0, 0.5);
    const [rightX, rightY] = project(1, 0.5);
    const [topX, topY] = project(0.5, 0);
    const [bottomX, bottomY] = project(0.5, 1);
    const [centerX, centerY] = project(0.5, 0.5);

    context.save();
    context.transform(rightX - leftX, rightY - leftY, bottomX - topX, bottomY - topY, centerX, centerY);
    context.drawImage(photo.image, left, top, side, side, -0.5, -0.5, 1, 1);
    context.restore();
  }

  function paintFace(face, tile, project) {
    const { corner, cornerTone, baseTone } = tile.fold;
    fillPart(SQUARE_POINTS, project, PAPER_COLOR);
    paintPhoto(face.photo, tile, project);
    fillPart(CORNER_POINTS[corner], project, toneOverlay(cornerTone));
    fillPart(CORNER_POINTS[OPPOSITE_CORNER[corner]], project, toneOverlay(baseTone));
    if (face.isBrushed) fillPart(CORNER_POINTS[tile.brushedCorner], project, tile.brushedShade);
  }

  /** Arredonda as arestas ao pixel físico para não aparecerem frestas entre peças paradas. */
  function tileBounds({ column, row }) {
    const size = layout.tileSize * layout.pixelRatio;
    const left = Math.round(column * size);
    const top = Math.round(row * size);
    return {
      left,
      top,
      width: Math.round((column + 1) * size) - left,
      height: Math.round((row + 1) * size) - top,
    };
  }

  function flatProjection(tile) {
    const { left, top, width, height } = tileBounds(tile);
    return (horizontal, vertical) => [left + horizontal * width, top + vertical * height];
  }

  function turningProjection(tile, angle) {
    const { left, top, width, height } = tileBounds(tile);
    return (horizontal, vertical) => {
      const across = (tile.turnsSideways ? horizontal : vertical) - 0.5;
      const along = (tile.turnsSideways ? vertical : horizontal) - 0.5;
      const perspective = CAMERA_DISTANCE / (CAMERA_DISTANCE - across * Math.sin(angle));
      const turnedAcross = across * Math.cos(angle) * perspective;
      const turnedAlong = along * perspective;
      const [offsetX, offsetY] = tile.turnsSideways ? [turnedAcross, turnedAlong] : [turnedAlong, turnedAcross];
      return [left + (0.5 + offsetX) * width, top + (0.5 + offsetY) * height];
    };
  }

  function drawTurningTile(tile, now) {
    const progress = easeInOut(Math.min(1, (now - tile.turnStartedAt) / TURN_DURATION));
    const isPastHalf = progress > 0.5;
    const angle = (isPastHalf ? progress - 1 : progress) * Math.PI;
    const project = turningProjection(tile, angle);

    context.save();
    tracePath(SQUARE_POINTS, project);
    context.clip();
    paintFace(isPastHalf ? tile.nextFace : tile.shownFace, tile, project);
    fillPart(SQUARE_POINTS, project, `rgba(255, 255, 255, ${Math.abs(Math.sin(angle)) * 0.14})`);
    context.restore();
  }

  function drawWall(now) {
    const turningTiles = tiles.filter((tile) => tile.nextFace);
    for (const tile of tiles) {
      if (tile.nextFace) fillPart(SQUARE_POINTS, flatProjection(tile), SLOT_COLOR);
      else paintFace(tile.shownFace, tile, flatProjection(tile));
    }
    for (const tile of turningTiles) drawTurningTile(tile, now);
    needsDrawing = turningTiles.length > 0;
  }

  function renderFrame() {
    const now = performance.now();
    if (!isPaused()) {
      if (now >= nextPhotoAt) showNextPhoto(waveOrigin());
      followPointer();
      driftPaper();
      brushTiles(now);
    }
    updateTiles(now);
    if (needsDrawing) drawWall(now);
    frameRequest = isOnScreen ? window.requestAnimationFrame(renderFrame) : 0;
  }

  /* ---------- Interação ---------- */

  function trackPointer(event) {
    const bounds = hero.getBoundingClientRect();
    pointer.targetX = event.clientX - bounds.left;
    pointer.targetY = event.clientY - bounds.top;
    if (pointer.isActive) return;
    pointer.x = pointer.targetX;
    pointer.y = pointer.targetY;
    pointer.isActive = true;
  }

  function releasePointer() {
    pointer.isActive = false;
  }

  function releaseTouch(event) {
    if (event.pointerType !== "mouse") releasePointer();
  }

  /** Fora do ecrã a parede não gasta bateria; ao voltar, a fotografia fica o tempo inteiro. */
  function runOnlyOnScreen([entry]) {
    isOnScreen = entry.isIntersecting;
    if (!isOnScreen || frameRequest) return;
    nextPhotoAt = performance.now() + PHOTO_DURATION;
    frameRequest = window.requestAnimationFrame(renderFrame);
  }

  function rebuildWhenResized() {
    if (hero.clientWidth !== layout.width || hero.clientHeight !== layout.height) buildWall();
  }

  function listen() {
    new ResizeObserver(rebuildWhenResized).observe(hero);
    new IntersectionObserver(runOnlyOnScreen).observe(hero);
    hero.addEventListener("pointermove", trackPointer, { passive: true });
    hero.addEventListener("pointerdown", trackPointer, { passive: true });
    hero.addEventListener("pointerleave", releasePointer);
    hero.addEventListener("pointercancel", releasePointer);
    hero.addEventListener("pointerup", releaseTouch);
  }

  /* ---------- Arranque ---------- */

  function scatterScraps() {
    const container = hero.querySelector(".scraps");
    for (const { left, size, duration, elapsed, color } of SCRAPS) {
      const scrap = document.createElement("span");
      scrap.style.cssText = `left:${left};width:${size}rem;background:${color};animation-duration:${duration}s;animation-delay:-${elapsed}s`;
      container.append(scrap);
    }
  }

  async function raiseWall() {
    const [firstPhoto, ...remainingPhotos] = PHOTOS;
    scatterScraps();
    await loadPhoto(firstPhoto);
    buildWall();
    nextPhotoAt = performance.now() + PHOTO_DURATION;
    listen();
    renderFrame();
    hero.classList.add("walled");
    remainingPhotos.forEach(loadPhoto);
  }

  raiseWall();
})();
