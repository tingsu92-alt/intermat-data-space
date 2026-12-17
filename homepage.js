const siteHeader = document.querySelector('.site-header');
function updateHeaderBackground() {
  if (window.scrollY > 32) siteHeader.classList.add('is-scrolled');
  else if (window.scrollY <= 8) siteHeader.classList.remove('is-scrolled');
}
window.addEventListener('scroll', updateHeaderBackground, { passive: true });
updateHeaderBackground();
new ResizeObserver(([entry]) => {
  document.documentElement.style.setProperty('--header-height', `${entry.target.offsetHeight}px`);
}).observe(siteHeader);

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let showAllProducts = false;

const hero = document.querySelector('.hero');
const heroTitle = hero.querySelector('h1');
new IntersectionObserver(([entry]) => {
  // Separate entry and exit thresholds keep small scroll movements from replaying the title.
  if (entry.intersectionRatio >= .25) heroTitle.classList.add('hero-title-writing');
  else if (entry.intersectionRatio <= .10) heroTitle.classList.remove('hero-title-writing');
}, { threshold: [.10, .25] }).observe(hero);


function activate(kind, button) {
  const buttons = [...document.querySelectorAll(`[data-${kind}]`)];
  const selection = Number(button.dataset[kind]);
  for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice === button));
  if (kind === 'product') {
    document.querySelectorAll('[data-kind]').forEach((product, index) => {
      product.hidden = selection === 0 ? !showAllProducts && index >= 8 : Number(product.dataset.kind) !== selection;
    });
    document.querySelector('.all-products').hidden = selection === 0 && showAllProducts;
    return;
  }
  if (kind === 'scene') {
    selectScene(sceneItems.findIndex(card => Number(card.dataset.sceneKind) === selection));
    return;
  }
  for (const panel of document.querySelectorAll(`[data-${kind}-panel]`)) {
    panel.hidden = Number(panel.dataset[`${kind}Panel`]) !== selection;
  }
}

for (const kind of ['product', 'scene', 'service']) {
  for (const button of document.querySelectorAll(`[data-${kind}]`)) {
    button.addEventListener('click', () => activate(kind, button));
  }
}
activate('product', document.querySelector('[data-product="0"]'));
document.querySelector('.all-products').addEventListener('click', () => {
  showAllProducts = true;
  const all = document.querySelector('[data-product="0"]');
  activate('product', all);
  all.focus();
});

const requestRail = document.querySelector('.request-rail');
const directionButtons = [...document.querySelectorAll('[data-request-direction]')];
function updateRail() {
  directionButtons[0].disabled = requestRail.scrollLeft <= 2;
  directionButtons[1].disabled = requestRail.scrollLeft >= requestRail.scrollWidth - requestRail.clientWidth - 2;
}
requestRail.addEventListener('scroll', updateRail, { passive: true });
new ResizeObserver(updateRail).observe(requestRail);
updateRail();
for (const button of directionButtons) {
  button.addEventListener('click', () => {
    requestRail.scrollBy({
      left: Number(button.dataset.requestDirection) * (requestRail.firstElementChild.offsetWidth + 16),
      behavior: reduceMotion.matches ? 'instant' : 'smooth',
    });
  });
}
document.querySelector('.all-requests').addEventListener('click', (event) => {
  requestRail.classList.add('expanded');
  document.querySelector('.rail-controls').hidden = true;
  requestRail.focus({ preventScroll: true });
  event.currentTarget.hidden = true;
});

const sceneItems = [...document.querySelectorAll('[data-scene-index]')];
const sceneSteps = [...document.querySelectorAll('[data-scene-step]')];
const sceneTrack = document.querySelector('.scene-accordion');
const narrowPreviewShare = .007;
const narrowPreviewCount = 3;
const previewWeights = sceneItems.slice(1 + narrowPreviewCount).map((_, i) => .5 ** i + .025);
const totalWeight = previewWeights.reduce((sum, weight) => sum + weight, 0);
const previewSpace = .35 - narrowPreviewCount * narrowPreviewShare;
const sceneShares = [
  .65,
  ...previewWeights.map(weight => previewSpace * weight / totalWeight),
  ...Array(narrowPreviewCount).fill(narrowPreviewShare),
];
const sceneAnimations = new Map();
let selectedScene = -1;

function selectScene(index, direction = Math.sign(index - selectedScene)) {
  if (index === selectedScene) return;
  const previous = selectedScene;
  const animate = previous >= 0 && !reduceMotion.matches;
  const trackWidth = sceneTrack.clientWidth;
  const starts = animate ? sceneItems.map(card => card.getBoundingClientRect()) : [];
  const copyStarts = animate ? [previous, index].map(cardIndex => {
    const copy = sceneItems[cardIndex].querySelector('.scene-card-copy');
    const style = getComputedStyle(copy);
    return { copy, opacity: Number(style.opacity), transform: style.transform };
  }) : [];
  sceneAnimations.forEach(animation => animation.cancel());
  sceneAnimations.clear();
  selectedScene = index;
  const active = sceneItems[index];
  const category = Number(active.dataset.sceneKind);
  document.querySelectorAll('[data-scene]').forEach(button => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.scene) === category));
  });
  for (const [cardIndex, card] of sceneItems.entries()) {
    const position = (cardIndex - index + sceneItems.length) % sceneItems.length;
    card.hidden = false;
    const startShare = sceneShares.slice(0, position).reduce((sum, share) => sum + share, 0);
    card.style.setProperty('--scene-slot', position);
    card.style.setProperty('--scene-start', startShare);
    card.style.setProperty('--scene-share', sceneShares[position]);
    card.dataset.expanded = String(card === active);
    card.querySelector('.scene-card-copy').inert = card !== active;
    card.querySelector('.scene-cover-trigger').setAttribute('aria-expanded', String(card === active));
  }
  if (animate) {
    const forward = direction > 0;
    const travel = forward
      ? (index - previous + sceneItems.length) % sceneItems.length
      : (previous - index + sceneItems.length) % sceneItems.length;
    const trackLeft = sceneTrack.getBoundingClientRect().left;
    const ends = sceneItems.map(card => card.getBoundingClientRect());
    const minWidth = ends[(index + sceneItems.length - 1) % sceneItems.length].width;
    const narrowAt = forward ? .58 : .18;
    const exitAt = forward ? .74 : .32;
    const gap = parseFloat(getComputedStyle(sceneTrack).columnGap);
    const timing = { duration: forward ? 1000 : 880, easing: forward ? 'linear' : 'cubic-bezier(.4,0,.2,1)' };
    const [outgoing, incoming] = copyStarts;
    const copyExit = { opacity: 0, transform: 'translate(44px, 22px)' };
    const copyHome = { opacity: 1, transform: 'translate(0, 0)' };
    const fadeEnd = forward ? exitAt : .64;
    const copyFade = { opacity: 0, transform: outgoing.transform };
    const enterEnd = forward ? exitAt : 1;

    sceneAnimations.set(outgoing.copy, outgoing.copy.animate([
      { opacity: outgoing.opacity, transform: outgoing.transform },
      { ...copyFade, offset: fadeEnd },
      copyFade,
    ], timing));
    const copyStart = incoming.opacity > 0
      ? { opacity: incoming.opacity, transform: incoming.transform }
      : copyExit;
    const copyFrames = [
      { ...copyStart, easing: 'cubic-bezier(.22,.61,.36,1)' },
      { ...copyHome, offset: enterEnd },
    ];
    if (enterEnd < 1) copyFrames.push({ ...copyHome, offset: 1 });
    sceneAnimations.set(incoming.copy, incoming.copy.animate(copyFrames, timing));

    for (const [cardIndex, card] of sceneItems.entries()) {
      const before = starts[cardIndex];
      const after = ends[cardIndex];
      const oldSlot = (cardIndex - previous + sceneItems.length) % sceneItems.length;
      const wraps = forward ? oldSlot < travel : oldSlot >= sceneItems.length - travel;
      const frames = [{ transform: `translateX(${before.left - after.left}px)`, width: `${before.width}px` }];
      if (wraps) {
        const rightEdge = trackLeft + trackWidth;
        const exit = forward ? trackLeft - minWidth : rightEdge;
        const entrance = forward ? rightEdge : trackLeft - after.width;
        const narrowPosition = forward ? trackLeft : rightEdge - minWidth;
        frames.push(
          { offset: narrowAt, transform: `translateX(${narrowPosition - after.left}px)`, width: `${minWidth}px` },
          { offset: exitAt, transform: `translateX(${exit - after.left}px)`, width: `${minWidth}px` },
          { offset: exitAt, transform: `translateX(${entrance - after.left}px)`, width: `${after.width}px` },
        );
      } else if (forward) {
        if (travel === 1 && cardIndex === index) {
          // Keep the gap as the outgoing card shrinks, then settle with the rest of the row.
          const left = trackLeft + minWidth + gap;
          const right = before.right + (after.right - before.right) * narrowAt / exitAt;
          frames.push({
            offset: narrowAt,
            transform: `translateX(${left - after.left}px)`,
            width: `${Math.min(after.width, right - left)}px`,
          });
        }
        frames.push({ offset: exitAt, transform: 'translateX(0)', width: `${after.width}px` });
      }
      frames.push({ transform: 'translateX(0)', width: `${after.width}px` });
      sceneAnimations.set(card, card.animate(frames, timing));
    }
  }
  sceneSteps[0].disabled = index === 0;
  sceneSteps[1].disabled = index === sceneItems.length - 1;
}
sceneItems.forEach((card,index) => card.querySelector('.scene-cover-trigger').addEventListener('click', () => selectScene(index, 1)));
sceneSteps.forEach(button => button.addEventListener('click', () => {
  const next = selectedScene + Number(button.dataset.sceneStep);
  if (next >= 0 && next < sceneItems.length) selectScene(next);
}));
selectScene(0);

const dialog = document.querySelector('#scene-dialog');
const close = dialog.querySelector('button');
const title = dialog.querySelector('h2');
const content = dialog.querySelector('.dialog-content');
function openDetails(card) {
  if (!card) return;
  title.textContent = card.querySelector('h3').textContent;
  const fullCard = card.cloneNode(true);
  fullCard.querySelector('button').remove();
  content.replaceChildren(fullCard);
  if (!dialog.open) dialog.showModal();
  close.focus();
}
for (const button of document.querySelectorAll('[data-scene-detail]')) {
  button.addEventListener('click', () => openDetails(button.closest('article')));
}
close.addEventListener('click', () => dialog.close());

if (new URLSearchParams(location.search).has('panel')) {
  document.querySelector('#scenes').scrollIntoView({ behavior: 'instant' });
  openDetails(document.querySelector('.scene-card'));
}

const searchForm = document.querySelector('.header-search');
const searchInput = searchForm.querySelector('input');
const searchToggle = searchForm.querySelector('button');
function toggleSearch(open) {
  searchForm.classList.toggle('is-open', open);
  searchInput.hidden = !open;
  searchToggle.setAttribute('aria-expanded', String(open));
  if (open) searchInput.focus();
}
searchToggle.addEventListener('click', () => toggleSearch(!searchForm.classList.contains('is-open')));
searchForm.addEventListener('keydown', event => {
  if (event.key === 'Escape') { toggleSearch(false); searchToggle.focus(); }
});
searchForm.addEventListener('submit', event => {
  event.preventDefault();
  const query = searchInput.value.trim().toLocaleLowerCase();
  document.querySelectorAll('[data-product]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.product === '0')));
  document.querySelectorAll('[data-kind]').forEach(card => { card.hidden = query !== '' && !card.textContent.toLocaleLowerCase().includes(query); });
  document.querySelector('.all-products').hidden = true;
  document.querySelector('#products').scrollIntoView({ behavior: reduceMotion.matches ? 'instant' : 'smooth' });
});

const cursorFine = matchMedia('(hover: hover) and (pointer: fine)');
const trailCanvas = document.createElement('canvas');
trailCanvas.className = 'page-cursor-trail';
trailCanvas.setAttribute('aria-hidden', 'true');
document.body.append(trailCanvas);
const trailContext = trailCanvas.getContext('2d');
const trailParticles = [];
let trailFrame = 0;
let lastTrailPoint;

function drawCursorTrail(now) {
  const width = trailCanvas.clientWidth;
  const height = trailCanvas.clientHeight;
  const density = Math.min(devicePixelRatio, 2);
  if (trailCanvas.width !== Math.round(width * density) || trailCanvas.height !== Math.round(height * density)) {
    trailCanvas.width = Math.round(width * density);
    trailCanvas.height = Math.round(height * density);
  }
  trailContext.setTransform(density, 0, 0, density, 0, 0);
  trailContext.clearRect(0, 0, width, height);
  for (let index = trailParticles.length - 1; index >= 0; index--) {
    const particle = trailParticles[index];
    const age = (now - particle.born) / 520;
    if (age >= 1 || reduceMotion.matches || !cursorFine.matches) {
      trailParticles.splice(index, 1);
      continue;
    }
    const x = particle.x + particle.driftX * age;
    const y = particle.y + particle.driftY * age;
    const radius = particle.radius * (1 - age * .55);
    const glow = trailContext.createRadialGradient(x, y, 0, x, y, radius * 3);
    glow.addColorStop(0, `hsla(${particle.hue}, 100%, 84%, ${.85 * (1 - age) ** 2})`);
    glow.addColorStop(1, `hsla(${particle.hue}, 100%, 62%, 0)`);
    trailContext.fillStyle = glow;
    trailContext.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
  }
  trailFrame = trailParticles.length ? requestAnimationFrame(drawCursorTrail) : 0;
}

window.addEventListener('pointermove', event => {
  if (!trailContext || event.pointerType !== 'mouse' || reduceMotion.matches || !cursorFine.matches) return;
  const x = event.clientX;
  const y = event.clientY;
  const previous = lastTrailPoint ?? { x, y };
  const distance = Math.hypot(x - previous.x, y - previous.y);
  if (lastTrailPoint && distance < 4) return;
  const count = Math.min(7, Math.max(1, Math.ceil(distance / 9)));
  for (let step = 1; step <= count; step++) {
    trailParticles.push({
      x: previous.x + (x - previous.x) * step / count,
      y: previous.y + (y - previous.y) * step / count,
      driftX: (Math.random() - .5) * 24,
      driftY: (Math.random() - .5) * 24,
      radius: 1.2 + Math.random() * 1.6,
      hue: 205 + Math.random() * 65,
      born: performance.now(),
    });
  }
  if (trailParticles.length > 100) trailParticles.splice(0, trailParticles.length - 100);
  lastTrailPoint = { x, y };
  if (!trailFrame) trailFrame = requestAnimationFrame(drawCursorTrail);
});
document.documentElement.addEventListener('pointerleave', () => { lastTrailPoint = undefined; });
window.addEventListener('scroll', () => { lastTrailPoint = undefined; }, { passive: true });
