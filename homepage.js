const siteHeader = document.querySelector('.site-header');
const discoverySurface = document.querySelector('.discovery-surface');

function updateHeaderBackground() {
  const reachesProducts = Math.round(discoverySurface.getBoundingClientRect().top) <= siteHeader.offsetHeight;
  siteHeader.classList.toggle('is-scrolled', reachesProducts);
  siteHeader.classList.toggle('is-hero-scrolled', !reachesProducts && window.scrollY > 8);
}

window.addEventListener('scroll', updateHeaderBackground, { passive: true });
updateHeaderBackground();
const headerLayoutObserver = new ResizeObserver(() => {
  document.documentElement.style.setProperty('--header-height', `${siteHeader.offsetHeight}px`);
  updateHeaderBackground();
});
headerLayoutObserver.observe(siteHeader);
headerLayoutObserver.observe(document.querySelector('.hero'));

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

let upwardScrollTimer = 0;
let upwardScrollFrame = 0;
let upwardScrollDistance = 0;

function cancelUpwardScrollTail() {
  clearTimeout(upwardScrollTimer);
  cancelAnimationFrame(upwardScrollFrame);
  upwardScrollDistance = 0;
}

window.addEventListener('wheel', event => {
  const mode = event.deltaMode;
  const amount = -event.deltaY;
  if (amount === 0 && event.deltaX === 0) return;
  if (amount <= 0 || reduceMotion.matches || event.ctrlKey || event.shiftKey
    || Math.abs(event.deltaX) >= amount) {
    cancelUpwardScrollTail();
    return;
  }

  // Nested scrollers keep their own wheel behavior.
  for (const node of event.composedPath()) {
    if (!(node instanceof Element) || node === document.scrollingElement) break;
    if (node.scrollHeight > node.clientHeight && /^(auto|scroll)$/.test(getComputedStyle(node).overflowY)) {
      cancelUpwardScrollTail();
      return;
    }
  }

  clearTimeout(upwardScrollTimer);
  cancelAnimationFrame(upwardScrollFrame);
  const pixels = mode === WheelEvent.DOM_DELTA_LINE ? amount * 16
    : mode === WheelEvent.DOM_DELTA_PAGE ? amount * window.innerHeight : amount;
  upwardScrollDistance = Math.min(144, upwardScrollDistance + pixels);
  upwardScrollTimer = setTimeout(() => {
    const travel = upwardScrollDistance;
    upwardScrollDistance = 0;
    if (travel < 6 || reduceMotion.matches || event.defaultPrevented) return;
    const start = window.scrollY;
    if (start <= 0) return;

    const distance = Math.min(start, Math.max(76, travel));
    const startedAt = performance.now();
    function easeUp(now) {
      const progress = Math.min(1, (now - startedAt) / 340);
      const eased = 1 - (1 - progress) ** 2;
      window.scrollTo({ top: start - distance * eased, behavior: 'instant' });
      if (progress < 1) upwardScrollFrame = requestAnimationFrame(easeUp);
    }

    upwardScrollFrame = requestAnimationFrame(easeUp);
  }, 56);
}, { passive: true });

window.addEventListener('keydown', cancelUpwardScrollTail);
window.addEventListener('pointerdown', cancelUpwardScrollTail, { passive: true });
reduceMotion.addEventListener('change', cancelUpwardScrollTail);

const hero = document.querySelector('.hero');
const heroTitle = hero.querySelector('h1');
new IntersectionObserver(([entry]) => {
  // Separate entry and exit thresholds keep small scroll movements from replaying the title.
  if (entry.intersectionRatio >= .25) heroTitle.classList.add('hero-title-writing');
  else if (entry.intersectionRatio <= .10) heroTitle.classList.remove('hero-title-writing');
}, { threshold: [.10, .25] }).observe(hero);


for (const tabs of document.querySelectorAll('.scene-toolbar .tabs')) {
  function positionIndicator() {
    const active = tabs.querySelector('button[aria-pressed="true"]');
    if (!active) return;
    const { paddingLeft, paddingRight } = getComputedStyle(active);
    const left = parseFloat(paddingLeft);
    const right = parseFloat(paddingRight);
    tabs.style.setProperty('--indicator-x', `${active.offsetLeft + left}px`);
    tabs.style.setProperty('--indicator-y', `${active.offsetTop + active.offsetHeight - 5}px`);
    tabs.style.setProperty('--indicator-width', `${active.offsetWidth - left - right}px`);
    tabs.setAttribute('data-tab-indicator', '');
  }

  positionIndicator();
  new MutationObserver(positionIndicator).observe(tabs, {
    subtree: true, attributes: true, attributeFilter: ['aria-pressed'],
  });
  const tabSizes = new ResizeObserver(positionIndicator);
  tabSizes.observe(tabs);
  tabs.querySelectorAll('button').forEach(button => tabSizes.observe(button));
}

const productGrid = document.querySelector('.products-grid');
const productCards = [...productGrid.querySelectorAll('[data-kind]')];
let productTransition;

function showProductCategory(selection, direction) {
  productTransition?.cancel();
  productTransition = undefined;
  function updateCards() {
    productCards.forEach((product, index) => {
      product.hidden = selection === 0 ? index >= 12 : Number(product.dataset.kind) !== selection;
    });
    document.querySelector('.all-products').hidden = selection !== 0;
  }
  if (!direction || reduceMotion.matches) {
    updateCards();
    return;
  }

  const exit = productGrid.animate([
    { transform: 'translateX(0)', opacity: 1 },
    { transform: `translateX(${-direction * 32}px)`, opacity: 0 },
  ], { duration: 145, easing: 'ease-in', fill: 'forwards' });
  productTransition = exit;
  exit.onfinish = () => {
    if (productTransition !== exit) return;
    updateCards();
    exit.cancel();
    productTransition = productGrid.animate([
      { transform: `translateX(${direction * 32}px)`, opacity: 0 },
      { transform: 'translateX(0)', opacity: 1 },
    ], { duration: 245, easing: 'cubic-bezier(.22,.7,.25,1)' });
  };
}

function activate(kind, button) {
  const buttons = [...document.querySelectorAll(`[data-${kind}]`)];
  const selection = Number(button.dataset[kind]);
  const previous = buttons.findIndex(choice => choice.getAttribute('aria-pressed') === 'true');
  for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice === button));
  if (kind === 'product') {
    showProductCategory(selection, previous < 0 ? 0 : Math.sign(buttons.indexOf(button) - previous));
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

if (!reduceMotion.matches) {
  sceneTrack.setAttribute('data-scene-intro-pending', '');
  const introObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) {
      if (!reduceMotion.matches) sceneTrack.setAttribute('data-scene-intro-pending', '');
      return;
    }
    if (entry.intersectionRatio < .2 || !sceneTrack.hasAttribute('data-scene-intro-pending')) return;
    sceneTrack.removeAttribute('data-scene-intro-pending');
    if (reduceMotion.matches) return;

    sceneAnimations.forEach(animation => animation.cancel());
    sceneAnimations.clear();
    const track = sceneTrack.getBoundingClientRect();
    const items = sceneItems
      .map(card => ({ card, bounds: card.getBoundingClientRect() }))
      .sort((first, second) => first.bounds.left - second.bounds.left);
    const stripWidth = Math.min(...items.map(item => item.bounds.width));
    const introGap = 3;
    const startLeft = track.right - (stripWidth + introGap) * (sceneItems.length - 1);
    const timing = { duration: 820, easing: 'cubic-bezier(.22,.7,.25,1)' };
    for (const [index, { card, bounds: end }] of items.entries()) {
      const x = startLeft + index * (stripWidth + introGap) - end.left;
      sceneAnimations.set(card, card.animate([
        { transform: `translateX(${x}px)`, width: `${stripWidth}px` },
        { transform: 'translateX(0)', width: `${end.width}px` },
      ], timing));
    }
    const copy = sceneItems[selectedScene].querySelector('.scene-card-copy');
    sceneAnimations.set(copy, copy.animate([
      { opacity: 0, transform: 'translateX(16px)' },
      { opacity: 1, transform: 'translateX(0)' },
    ], { delay: 350, duration: 470, easing: timing.easing, fill: 'backwards' }));
  }, { threshold: [0, .2] });
  introObserver.observe(sceneTrack);
}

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
  productTransition?.cancel();
  productTransition = undefined;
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
const trailColor = "232, 146, 20";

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
    glow.addColorStop(0, `rgba(${trailColor}, ${.85 * (1 - age) ** 2})`);
    glow.addColorStop(1, `rgba(${trailColor}, 0)`);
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
      born: performance.now(),
    });
  }
  if (trailParticles.length > 100) trailParticles.splice(0, trailParticles.length - 100);
  lastTrailPoint = { x, y };
  if (!trailFrame) trailFrame = requestAnimationFrame(drawCursorTrail);
});
document.documentElement.addEventListener('pointerleave', () => { lastTrailPoint = undefined; });
window.addEventListener('scroll', () => { lastTrailPoint = undefined; }, { passive: true });

const serviceScrollSection = document.querySelector('.service-scroll-section');
const serviceSticky = serviceScrollSection.querySelector('.service-sticky');
const serviceHeadingBlock = serviceSticky.querySelector('.section-heading');
const serviceHeadingTrack = serviceHeadingBlock.parentElement;
const serviceHeading = serviceHeadingBlock.querySelector('h2');
const serviceStack = serviceSticky.querySelector('.service-stack');
const servicePanels = serviceStack.querySelectorAll('.service-panel');
const serviceReleaseCard = servicePanels[servicePanels.length - 1];
const servicePinLayout = new ResizeObserver(() => {
  const headingHeight = serviceHeadingBlock.getBoundingClientRect().height;
  const stackTop = serviceSticky.getBoundingClientRect().top;
  const release = serviceReleaseCard.getBoundingClientRect();
  const releaseBottom = release.bottom - stackTop;
  serviceHeadingBlock.style.setProperty('--service-heading-height', `${headingHeight}px`);
  serviceHeadingTrack.style.setProperty('--service-heading-track-height', `${releaseBottom}px`);
});
servicePinLayout.observe(serviceHeadingBlock);
servicePinLayout.observe(serviceStack);
const serviceSingleColumn = matchMedia('(max-width: 880px)');
let serviceIntroFrame = 0;
let previousServiceScroll = window.scrollY;
let serviceReverseStart = 150;

function scrubServiceIntro() {
  serviceIntroFrame = 0;
  const movingUp = window.scrollY < previousServiceScroll;
  previousServiceScroll = window.scrollY;
  const phase = serviceSticky.dataset.intro;
  if (reduceMotion.matches || (phase !== 'scrubbing' && (phase !== 'complete' || !movingUp))) return;
  const firstCardTop = servicePanels[0].getBoundingClientRect().top;
  const distance = Math.min(330, window.innerHeight * .27);
  const progress = Math.max(0, Math.min(1, 1 - (firstCardTop - serviceReverseStart) / distance));
  serviceSticky.style.setProperty('--service-reentry-progress', progress);
  serviceSticky.dataset.intro = progress === 1 ? 'complete' : 'scrubbing';
}

window.addEventListener('scroll', () => {
  if (!serviceIntroFrame) serviceIntroFrame = requestAnimationFrame(scrubServiceIntro);
}, { passive: true });


function positionServiceIntro() {
  const stickyBounds = serviceSticky.getBoundingClientRect();
  const headingLeft = serviceHeadingBlock.getBoundingClientRect().left;
  const offset = serviceSingleColumn.matches ? 0
    : stickyBounds.left + (stickyBounds.width - serviceHeading.offsetWidth) / 2 - headingLeft;
  const rail = document.querySelector('#spaces .space-tiles');
  const card = rail.querySelector('.space-tile');
  const railTop = rail.getBoundingClientRect().top + parseFloat(getComputedStyle(rail).paddingTop);
  const titleOffset = parseFloat(getComputedStyle(serviceHeadingBlock).marginTop);
  const sectionTop = serviceScrollSection.getBoundingClientRect().top + parseFloat(getComputedStyle(serviceScrollSection).paddingTop);
  const rise = railTop + card.offsetHeight + 230 - (sectionTop + titleOffset);
  serviceSticky.style.setProperty('--service-title-center', `${offset}px`);
  serviceSticky.style.setProperty('--service-title-start-y', `${rise}px`);
}

if (!reduceMotion.matches) {
  positionServiceIntro();
  serviceSticky.dataset.intro = 'waiting';
  const introSize = new ResizeObserver(positionServiceIntro);
  introSize.observe(serviceSticky);
  introSize.observe(serviceHeading);
  introSize.observe(document.querySelector('#spaces .space-tiles'));
  const introEntry = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || entry.intersectionRatio < .35) return;
    introEntry.disconnect();
    if (serviceSticky.dataset.intro === 'waiting') serviceSticky.dataset.intro = 'playing';
  }, { threshold: [.35], rootMargin: "0px 0px -20% 0px" });
  introEntry.observe(serviceHeading);
  serviceStack.addEventListener('animationend', event => {
    if (event.animationName !== 'service-first-card' || serviceSticky.dataset.intro !== 'playing') return;
    serviceReverseStart = Math.max(150, Math.min(window.innerHeight * .7, servicePanels[0].getBoundingClientRect().top));
    serviceSticky.dataset.intro = 'complete';
  });
}

reduceMotion.addEventListener('change', () => {
  if (reduceMotion.matches) delete serviceSticky.dataset.intro;
});


const spaceRail = document.querySelector('#spaces .space-tiles');
const spaceCards = [...spaceRail.querySelectorAll('.space-tile')];
const spaceStatus = document.querySelector('.space-carousel-status');
const spaceViewAll = document.querySelector('.space-view-all');
let spaceExpanded = false;
let spaceRailVisible = false;
let spaceAutoplayTimer = 0;

function scheduleSpaceAutoplay() {
  clearTimeout(spaceAutoplayTimer);
  if (!spaceRailVisible || spaceExpanded || reduceMotion.matches || document.hidden) return;
  spaceAutoplayTimer = setTimeout(() => {
    if (!spaceDrag && !spaceRail.matches(':hover, :focus-within')) centerSpaceCard(spaceIndex + 1);
    else scheduleSpaceAutoplay();
  }, 3000);
}

new IntersectionObserver(([entry]) => {
  spaceRailVisible = entry.isIntersecting && entry.intersectionRatio >= .35;
  scheduleSpaceAutoplay();
}, { threshold: [.35] }).observe(spaceRail);
reduceMotion.addEventListener('change', scheduleSpaceAutoplay);
document.addEventListener('visibilitychange', scheduleSpaceAutoplay);
spaceRail.addEventListener('pointerleave', scheduleSpaceAutoplay);

spaceViewAll.hidden = false;
spaceViewAll.addEventListener('click', () => {
  spaceExpanded = !spaceExpanded;
  spaceRail.toggleAttribute('data-arc', !spaceExpanded);
  spaceViewAll.setAttribute('aria-expanded', String(spaceExpanded));
  spaceViewAll.querySelector('span').textContent = spaceExpanded ? '返回轮播' : '查看全部空间';
  if (spaceExpanded) {
    cancelAnimationFrame(spaceMotionFrame);
    spacePosition = spaceIndex;
    spaceCards.forEach(card => {
      card.style.removeProperty('visibility');
      card.querySelector('.button').tabIndex = 0;
    });
    scheduleSpaceAutoplay();
  } else {
    centerSpaceCard(spaceIndex);
  }
});

let spaceIndex = 0;
let spacePosition = 0;
let spaceMotionFrame = 0;
let spaceDrag;
let skipSpaceClick = false;

function spaceStepWidth() {
  return spaceCards[0].offsetWidth * 1.24;
}

function renderSpaceArc(position) {
  spacePosition = position;
  const count = spaceCards.length;
  const step = spaceStepWidth();
  spaceCards.forEach((card, index) => {
    const offset = ((index - position + count / 2) % count + count) % count - count / 2;
    const distance = Math.abs(offset);
    card.style.setProperty('--space-x', `${offset * step}px`);
    card.style.setProperty('--space-y', `${distance ** 1.7 * Math.min(68, step * .14)}px`);
    card.style.setProperty('--space-angle', `${offset * 13}deg`);
    const opacity = Math.max(0, Math.min(1, (1.85 - distance) / .35));
    card.style.setProperty('--space-opacity', String(opacity));
    card.style.setProperty('--space-depth', String(20 - Math.round(distance * 8)));
    card.style.visibility = opacity > 0 ? 'visible' : 'hidden';
  });
}

function centerSpaceCard(index) {
  spaceIndex = index;
  const selected = (index % spaceCards.length + spaceCards.length) % spaceCards.length;
  spaceStatus.textContent = `${spaceCards[selected].querySelector('h3').textContent}，${selected + 1} / ${spaceCards.length}`;
  spaceCards.forEach((card, cardIndex) => {
    card.toggleAttribute('data-current', cardIndex === selected);
    card.querySelector('.button').tabIndex = cardIndex === selected ? 0 : -1;
  });
  cancelAnimationFrame(spaceMotionFrame);
  const start = spacePosition;
  if (start === index || reduceMotion.matches) {
    renderSpaceArc(index);
  } else {
    const startedAt = performance.now();
    function advance(now) {
      const progress = Math.min(1, (now - startedAt) / 460);
      renderSpaceArc(start + (index - start) * (1 - (1 - progress) ** 3));
      if (progress < 1) spaceMotionFrame = requestAnimationFrame(advance);
    }
    spaceMotionFrame = requestAnimationFrame(advance);
  }
  scheduleSpaceAutoplay();
}

spaceRail.setAttribute('data-arc', '');
centerSpaceCard(0);
new ResizeObserver(() => { if (!spaceExpanded) renderSpaceArc(spacePosition); }).observe(spaceRail);
spaceRail.addEventListener('keydown', event => {
  if (spaceExpanded || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
  event.preventDefault();
  centerSpaceCard(spaceIndex + (event.key === 'ArrowRight' ? 1 : -1));
});

spaceRail.addEventListener('pointerdown', event => {
  if (spaceExpanded || !event.isPrimary || event.button !== 0 || event.target.closest('a, button')) return;
  skipSpaceClick = false;
  spaceDrag = { id: event.pointerId, start: event.clientX, lastX: event.clientX, lastTime: event.timeStamp, velocity: 0, offset: 0, active: false };
});
spaceRail.addEventListener('pointermove', event => {
  if (spaceDrag?.id !== event.pointerId) return;
  const distance = event.clientX - spaceDrag.start;
  if (!spaceDrag.active) {
    if (Math.abs(distance) < 6) return;
    spaceDrag.active = true;
    cancelAnimationFrame(spaceMotionFrame);
    spaceDrag.origin = spacePosition;
    spaceRail.setPointerCapture(event.pointerId);
    spaceRail.setAttribute('data-dragging', '');
  }
  const elapsed = Math.max(8, event.timeStamp - spaceDrag.lastTime);
  const velocity = (spaceDrag.lastX - event.clientX) / elapsed;
  spaceDrag.velocity = spaceDrag.velocity * .35 + velocity * .65;
  spaceDrag.lastX = event.clientX;
  spaceDrag.lastTime = event.timeStamp;
  spaceDrag.offset = -distance / spaceStepWidth();
  renderSpaceArc(spaceDrag.origin + spaceDrag.offset);
});
function finishSpaceDrag(event) {
  if (spaceDrag?.id !== event.pointerId) return;
  const { offset, active, velocity, lastTime, origin } = spaceDrag;
  spaceDrag = undefined;
  if (!active) return;
  skipSpaceClick = true;
  spaceRail.removeAttribute('data-dragging');
  const coast = !reduceMotion.matches && event.timeStamp - lastTime < 90
    ? Math.max(-.4, Math.min(.4, velocity * 145 / spaceStepWidth())) : 0;
  const projected = origin - spaceIndex + offset + coast;
  const steps = Math.abs(projected) < .17 || event.type !== 'pointerup' ? 0
    : Math.sign(projected) * Math.max(1, Math.round(Math.abs(projected)));
  centerSpaceCard(spaceIndex + steps);
}
spaceRail.addEventListener('pointerup', finishSpaceDrag);
spaceRail.addEventListener('pointercancel', finishSpaceDrag);
spaceRail.addEventListener('lostpointercapture', finishSpaceDrag);
spaceRail.addEventListener('click', event => {
  if (spaceExpanded) return;
  if (skipSpaceClick) {
    skipSpaceClick = false;
    event.preventDefault();
    return;
  }
  if (event.target.closest('a, button')) return;
  const clicked = spaceCards.indexOf(event.target.closest('.space-tile'));
  if (clicked < 0) return;
  const count = spaceCards.length;
  const offset = ((clicked - spaceIndex + count / 2) % count + count) % count - count / 2;
  centerSpaceCard(spaceIndex + offset);
});
