import { metalPalette, metalEnvironment } from './metallic-studio.js?v=homepage-globes-20261221-v2';
import * as THREE from 'three';
import { RoundedBoxGeometry } from './hero-motion/vendor/RoundedBoxGeometry.js';

const section = document.querySelector('#requests');
const host = section.querySelector('.request-globe');
const stage = section.querySelector('.request-stage');
const popup = section.querySelector('.request-popup');
section.querySelector('.request-picker')?.remove();
const titles = new Set();
const cards = [...section.querySelectorAll('.request-rail article')].filter(card => {
  const title = card.querySelector('h3').textContent;
  if (titles.has(title)) return false;
  titles.add(title);
  return true;
});
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let visible = false;
let selectedCube = null;
let selected = -1;
let hovering = false;
let cardHover = false;
let keyboardHold = false;
let nextAt = 0;
let view;
let hoverStarted = 0;
let lastHoverCube = null;
const ns = 'http://www.w3.org/2000/svg';
const overlay = document.createElementNS(ns, 'svg');
overlay.classList.add('request-network');
overlay.setAttribute('aria-hidden', 'true');
stage.append(overlay);
const links = document.createElementNS(ns, 'path');
const leader = document.createElementNS(ns, 'path');
leader.classList.add('request-leader');
overlay.append(links, leader);
const fixedNumbers = [12, 24, 32, 49, 59, 65, 71, 77, 82, 88, 90, 96];
const labelPoints = [];
const labels = Array.from({ length: 12 }, () => {
  const group = document.createElementNS(ns, 'g');
  const cross = document.createElementNS(ns, 'path');
  cross.setAttribute('d', 'M-4 0H4M0-4V4');
  const text = document.createElementNS(ns, 'text');
  text.setAttribute('x', '-10');
  text.setAttribute('y', '-12');
  group.append(cross, text);
  overlay.append(group);
  return { group, text };
});
host.setAttribute('role', 'group');
host.removeAttribute('aria-hidden');
host.setAttribute('aria-label', '交互需求球体，移动鼠标探索需求；聚焦后按方向键切换，Esc 恢复自动展示');
host.tabIndex = 0;
popup.setAttribute('aria-label', '当前数据需求');

function showRequest(cube) {
  if (!cube) return;
  selectedCube = cube;
  const index = cube.userData.request;
  if (selected !== index) {
    selected = index;
    const card = cards[index].cloneNode(true);
    card.querySelector('p')?.remove();
    card.querySelector('img')?.remove();
    popup.replaceChildren(card);
    if (!reduced.matches) card.animate([
      { opacity: 0, transform: 'translateY(12px) scale(.96)' },
      { opacity: 1, transform: 'translateY(0) scale(1)' },
    ], { duration: 360, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
  stage.dataset.mode = hovering ? 'pointer' : keyboardHold ? 'keyboard' : 'auto';
  stage.dataset.node = String(cube.userData.id);
}
function randomFocus(now = performance.now()) {
  showRequest(view?.randomFrontCube(selectedCube));
  nextAt = now + 2200;
}
popup.addEventListener('pointerenter', () => { cardHover = true; });
popup.addEventListener('pointerleave', () => { cardHover = false; nextAt = performance.now() + 1800; });
host.addEventListener('keydown', event => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(event.key)) {
    event.preventDefault(); keyboardHold = true; randomFocus();
  } else if (event.key === 'Escape') {
    keyboardHold = false; hovering = false; nextAt = 0;
  }
});
host.addEventListener('blur', () => { keyboardHold = false; });

function createGlobe() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  host.append(renderer.domElement);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.environment = metalEnvironment(renderer);
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 60);
  camera.position.z = 10;
  const shell = new THREE.Group();
  shell.scale.setScalar(1.1);
  scene.add(shell, new THREE.HemisphereLight(0xe5edf5, 0x20202a, .75));
  for (const [color, intensity, x, y, z] of [
    [0xfff4e8, 1.8, -3, 4, 5], [0xc9dfef, 1.25, 4, 0, 2], [0xe7b689, .8, 0, -3, -4],
  ]) {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(x, y, z); scene.add(light);
  }
  const geometry = new RoundedBoxGeometry(.34, .34, .34, 2, .045);
  const cubes = [];
  const count = 150;
  // Material category colors are illustrative; they do not claim pure-metal appearance.
  const materialGroups = [
    { name: '铜', color: metalPalette[0] },
    { name: '稀土（钕为主）', color: metalPalette[1] },
    { name: '锂', color: metalPalette[2] },
    { name: '镍', color: metalPalette[3] },
    { name: '钴', color: metalPalette[4] },
  ];
  const materialAssignments = Array.from({ length: count }, (_, i) => i % materialGroups.length);
  for (let i = materialAssignments.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [materialAssignments[i], materialAssignments[j]] = [materialAssignments[j], materialAssignments[i]];
  }
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + .5) * 2 / count;
    const radius = Math.sqrt(1 - y * y);
    const theta = i * Math.PI * (3 - Math.sqrt(5));
    const normal = new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
    const materialGroup = materialGroups[materialAssignments[i]];
    const material = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(materialGroup.color),
      metalness: .9, roughness: .24, envMapIntensity: 1.9, clearcoat: .35, clearcoatRoughness: .16, emissive: 0x252631, emissiveIntensity: .015,
    });
    const cube = new THREE.Mesh(geometry, material);
    cube.position.copy(normal).multiplyScalar(2.25);
    cube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    Object.assign(cube.userData, { request: i % cards.length, materialCategory: materialGroup.name, normal, id: i, pull: 0, hoverScale: 0 });
    shell.add(cube); cubes.push(cube);
  }
  // Raycast an undeformed shell, independent of the animated visible cubes.
  const pickShell = new THREE.Group();
  const pickMaterial = new THREE.MeshBasicMaterial();
  const pickCubes = cubes.map(cube => {
    const proxy = new THREE.Mesh(geometry, pickMaterial);
    proxy.position.copy(cube.userData.normal).multiplyScalar(2.25);
    proxy.quaternion.copy(cube.quaternion);
    proxy.userData.cube = cube;
    pickShell.add(proxy);
    return proxy;
  });
  let pendingCube = null, pendingSince = 0;
  let acceptedX = -Infinity, acceptedY = -Infinity;
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const world = new THREE.Vector3();
  const hitPoint = new THREE.Vector3();
  const bounds = new THREE.Sphere(new THREE.Vector3(), 2.55);
  let pointerX = 0, pointerY = 0, pointerInside = false;
  let entranceTime = reduced.matches ? 3 : 0;
  let entranceDone = reduced.matches;
  const entrancePosition = new THREE.Vector3();
  const spherePosition = new THREE.Vector3();
  const faceAxis = new THREE.Vector3(0,0,1);
  const entranceRotation = new THREE.Quaternion();
  const turnAxis = new THREE.Vector3(0,1,0);
  function focusPointer() {
    if (!entranceDone) return;
    ray.setFromCamera(pointer, camera);
    if (!ray.ray.intersectSphere(bounds, hitPoint)) { hovering = false; lastHoverCube = null; return; }
    shell.updateMatrixWorld(true);
    pickShell.quaternion.copy(shell.quaternion);
    pickShell.updateMatrixWorld(true);
    const local = shell.worldToLocal(hitPoint.clone()).normalize();
    const directHit = ray.intersectObjects(pickCubes, false)[0]?.object.userData.cube;
    let nearest = directHit ?? null, score = -Infinity;
    for (const cube of directHit ? [] : cubes) {
      const dot = cube.userData.normal.dot(local);
      if (dot > score) { score = dot; nearest = cube; }
    }
    const now = performance.now();
    if (hovering && nearest !== lastHoverCube) {
      // Ignore boundary jitter; intentional moves must settle on a new target.
      if (Math.hypot(pointerX-acceptedX,pointerY-acceptedY) < 10) return;
      if (pendingCube !== nearest) { pendingCube=nearest; pendingSince=now; return; }
      if (now-pendingSince < 100) return;
    }
    pendingCube = null;
    hovering = true; keyboardHold = false;
    if (nearest !== lastHoverCube) {
      lastHoverCube = nearest; hoverStarted = now;
      acceptedX=pointerX; acceptedY=pointerY;
      stage.dataset.cardVisible = 'false';
    }
    if (nearest !== selectedCube) showRequest(nearest);
    stage.dataset.mode = 'pointer';
  }
  host.addEventListener('pointermove', event => {
    const box = host.getBoundingClientRect();
    pointerX = event.clientX; pointerY = event.clientY;
    pointer.set((pointerX - box.left) / box.width * 2 - 1, 1 - (pointerY - box.top) / box.height * 2);
    pointerInside = true; focusPointer();
    host.style.cursor = hovering ? 'pointer' : '';
  });
  host.addEventListener('pointerleave', () => {
    pointerInside = false; hovering = false; lastHoverCube = null; host.style.cursor = '';
    pendingCube = null;
    stage.dataset.mode = 'auto'; nextAt = performance.now() + 1800;
  });
  function resize() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Fit the full 2.25-radius shell plus the 1.75-unit outward pull and labels.
    camera.position.z = Math.max(13.25, 10.2 / camera.aspect);
    camera.setViewOffset(width, height, 0, 64, width, height);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host); resize();
  function projected(cube) {
    cube.getWorldPosition(world).project(camera);
    return { x: (world.x + 1) * host.clientWidth / 2, y: (1 - world.y) * host.clientHeight / 2 };
  }
  let previousTime = 0;
  const flowDirection = new THREE.Vector3(0,0,1);
  let cycleTime = 0;
  let cycleCube = null;
  let waveStrength = 0;
  const smooth = t => t*t*(3-2*t);
  function updateFlow(delta) {
    if (!cycleCube || cycleTime >= 2.7) {
      cycleTime = 0;
      cycleCube = view.randomFrontCube(cycleCube);
    }
    cycleTime += delta;
    flowDirection.copy(cycleCube.userData.normal);
    showRequest(cycleCube);
    if (cycleTime <= 1) waveStrength = smooth(cycleTime);
    else if (cycleTime <= 2) waveStrength = 1-2*smooth(cycleTime-1);
    else waveStrength = -1+smooth(Math.min(1,(cycleTime-2)/.7));
  }
  let neighbors = [];
  let lastCube = null;
  const cardPoint = { x: null, y: null };
  function drawOverlay(now, delta) {
    if (!selectedCube) return;
    const width = stage.clientWidth, height = stage.clientHeight;
    overlay.setAttribute('viewBox', `0 0 ${width} ${height}`);
    if (lastCube !== selectedCube) {
      lastCube = selectedCube;
      neighbors = cubes.slice().sort((a,b) => b.userData.normal.dot(selectedCube.userData.normal) - a.userData.normal.dot(selectedCube.userData.normal)).slice(0,12);
    }
    const candidates = neighbors.map(projected);
    const destinations = [candidates.shift()];
    // Match the remaining nodes by proximity so labels retain their spatial
    // order rather than crossing and bunching up each time cube ranks change.
    for (let i=1;i<12;i++) {
      let best=0;
      if (labelPoints[i]) {
        let distance=Infinity;
        candidates.forEach((p,j)=>{
          const d=(p.x-labelPoints[i].x)**2+(p.y-labelPoints[i].y)**2;
          if(d<distance) { distance=d; best=j; }
        });
      }
      destinations.push(candidates.splice(best,1)[0]);
    }
    // Keep every endpoint alive across focus changes; the graph follows the same
    // moving cap instead of replacing all of its screen-space anchors at once.
    const follow = reduced.matches ? 1 : 1-Math.exp(-delta*4);
    const points = destinations.map((destination,i)=>{
      if (!labelPoints[i]) labelPoints[i] = {...destination};
      labelPoints[i].x = THREE.MathUtils.lerp(labelPoints[i].x,destination.x,follow);
      labelPoints[i].y = THREE.MathUtils.lerp(labelPoints[i].y,destination.y,follow);
      return labelPoints[i];
    });
    const primary = points[0];
    const amount = reduced.matches ? 1 : Math.min(1, delta * 8);
    const cardWidth = popup.offsetWidth, cardHeight = popup.offsetHeight;
    const shellPoints = cubes.map(projected);
    const shellLeft = Math.min(...shellPoints.map(p=>p.x))-24;
    const shellRight = Math.max(...shellPoints.map(p=>p.x))+24;
    const selectedPosition = projected(selectedCube);
    const rightSide = selectedPosition.x >= width / 2;
    let x = rightSide ? shellRight+36 : shellLeft-cardWidth-36;
    let y = primary.y - cardHeight - 26;
    x = THREE.MathUtils.clamp(x, 12, Math.max(12, width-cardWidth-12));
    y = THREE.MathUtils.clamp(y, 12, Math.max(12,height-cardHeight-12));
    {
      const switchedSide = popup.dataset.side !== (rightSide ? "right" : "left");
      cardPoint.x = cardPoint.x === null || switchedSide ? x : THREE.MathUtils.lerp(cardPoint.x,x,amount);
      cardPoint.y = cardPoint.y === null ? y : THREE.MathUtils.lerp(cardPoint.y,y,amount);
    }
    popup.style.left = `${cardPoint.x}px`; popup.style.top = `${cardPoint.y}px`;
    popup.dataset.side = rightSide ? 'right' : 'left';
    const endX = rightSide ? cardPoint.x : cardPoint.x+cardWidth;
    const endY = cardPoint.y+cardHeight-24;
    leader.style.display = stage.dataset.cardVisible === 'true' ? '' : 'none';
    leader.setAttribute('d',`M${primary.x} ${primary.y}L${endX+(rightSide?-16:16)} ${endY}H${endX}`);
    links.setAttribute('d',points.slice(1).map(p=>`M${primary.x} ${primary.y}L${p.x} ${p.y}`).join(''));
    labels.forEach(({group,text},i)=>{
      group.setAttribute('transform',`translate(${points[i].x} ${points[i].y})`);
      text.textContent = String(fixedNumbers[i]);
    });
  }
  const boundaryPoint = new THREE.Vector3();
  const boundaryBase = new THREE.Vector3();
  function safePull(cube, direction, requested) {
    if (requested <= 0) return requested;
    boundaryBase.copy(cube.userData.normal).multiplyScalar(2.25);
    // Reserve space for cube corners and labels; never clip the visible mesh.
    const marginX = Math.min(.3, 96 / host.clientWidth);
    const marginY = Math.min(.3, 112 / host.clientHeight);
    const fits = amount => {
      boundaryPoint.copy(boundaryBase).addScaledVector(direction, amount);
      boundaryPoint.applyMatrix4(shell.matrixWorld).project(camera);
      return Math.abs(boundaryPoint.x) <= 1-marginX && Math.abs(boundaryPoint.y) <= 1-marginY;
    };
    if (fits(requested)) return requested;
    let low=0, high=requested;
    for(let i=0;i<9;i++) {
      const mid=(low+high)/2;
      if(fits(mid)) low=mid; else high=mid;
    }
    return low;
  }
  function frame(now) {
    const delta = previousTime ? Math.min((now-previousTime)/1000,.05) : .016;
    previousTime=now;
    if (visible && !document.hidden) {
      entranceTime = Math.min(3, entranceTime + delta);
      entranceDone = entranceTime >= 3;
      const interactive = entranceDone && (hovering || cardHover || keyboardHold);
      if (entranceDone && !interactive && !reduced.matches) shell.rotation.y += delta * .16;
      if (!selectedCube) randomFocus(now);
      overlay.style.opacity = interactive ? "1" : "0";
      stage.dataset.mode = interactive ? 'pointer' : 'auto';
      stage.dataset.cardVisible = String(interactive && (cardHover || keyboardHold || now-hoverStarted >= 320));
      if (pointerInside && hovering && !cardHover) focusPointer();
      for (const cube of cubes) {
        const focus = interactive && selectedCube ? selectedCube.userData.normal : flowDirection;
        const dot = cube.userData.normal.dot(focus);
        // A wide Gaussian cap travels continuously across the spherical shell.
        const distance = 1-dot;
        const influence = Math.exp(-distance*3.2);
        // A signed radial wave makes one band rise while the next sinks.
        const wave = 0;
        const target = safePull(cube, focus, influence*.975*(interactive ? 1 : wave));
        cube.userData.pull = THREE.MathUtils.lerp(cube.userData.pull,target,reduced.matches?1:1-Math.exp(-delta*7));
        cube.userData.pull = safePull(cube, focus, cube.userData.pull);
        const ripple = 0;
        cube.position.copy(cube.userData.normal).multiplyScalar(2.25+ripple);
        // Pull the whole neighborhood in one shared direction, beyond the shell.
        cube.position.addScaledVector(focus, cube.userData.pull);
        const hoverTarget = interactive && cube===selectedCube ? 1 : 0;
        cube.userData.hoverScale=THREE.MathUtils.lerp(cube.userData.hoverScale,hoverTarget,reduced.matches?1:1-Math.exp(-delta*10));
        const scale=1+cube.userData.pull*.06+cube.userData.hoverScale*.28;
        cube.scale.setScalar(scale);
        cube.material.emissiveIntensity=.015+Math.abs(cube.userData.pull)*.04+cube.userData.hoverScale*.09;
        if (!entranceDone) {
          const id=cube.userData.id;
          const side=id%2===0 ? -1 : 1;
          const rank=Math.floor(id/2)/74;
          const seed=(Math.sin(id*127.1+31.7)*43758.5453)%1;
          const random=seed-Math.floor(seed);
          const depthSeed=(Math.sin(id*73.31+19.1)*19417.13)%1;
          const depthRandom=depthSeed-Math.floor(depthSeed);
          const travel=THREE.MathUtils.clamp((entranceTime-random*.38)/(.58+depthRandom*.36),0,1);
          const arrive=smooth(travel);
          const phase=rank*Math.PI*6+entranceTime*5;
          // Start beyond the full page edge, including perspective at the far depth.
          const startX=side*camera.aspect*(7.5+random*5);
          // Spread the arrivals across the entire height instead of two ribbons.
          const spread=((id*47)%151)/150;
          const startY=(spread-.5)*10;
          const drift=Math.sin(rank*17.3)*.65*Math.sin(Math.PI*travel);
          const x=startX*(1-arrive)+Math.sin(id*3.17)*1.8*Math.sin(Math.PI*travel);
          const y=startY*(1-arrive)+drift;
          const z=(-5+depthRandom*7)*(1-arrive);
          // One vertical, tapered funnel forms after the broad side arrivals.
          const vortexBlend=smooth(THREE.MathUtils.clamp((entranceTime-1.0-random*.18)/.5,0,1));
          const funnelHeight=-2.4+rank*4.8;
          const vortexRadius=.18+Math.pow(rank,.8)*2.25;
          const angle=rank*Math.PI*10+entranceTime*7.5;
          entrancePosition.set(
            THREE.MathUtils.lerp(x,Math.cos(angle)*vortexRadius,vortexBlend),
            THREE.MathUtils.lerp(y,funnelHeight,vortexBlend),
            THREE.MathUtils.lerp(z,Math.sin(angle)*vortexRadius,vortexBlend)
          );
          const form=smooth(THREE.MathUtils.clamp((entranceTime-1.65)/1.35,0,1));
          cube.position.lerpVectors(entrancePosition,spherePosition.copy(cube.userData.normal).multiplyScalar(2.25),form);
          const growing=THREE.MathUtils.lerp(.06+.7*rank,1,smooth(travel));
          cube.scale.setScalar(THREE.MathUtils.lerp(growing,1,form));
          entranceRotation.setFromAxisAngle(turnAxis,phase+entranceTime*2);
          cube.quaternion.setFromUnitVectors(faceAxis,cube.userData.normal);
          entranceRotation.slerp(cube.quaternion,form);
          cube.quaternion.copy(entranceRotation);
        }
      }
      stage.dataset.phase = !entranceDone ? entranceTime<.9 ? "fly-in" : entranceTime<1.65 ? "tornado" : "forming" : interactive ? "hover" : "rotating";
      stage.dataset.displacement = (interactive ? .975 : 0).toFixed(3);
      shell.updateMatrixWorld(true);
      renderer.render(scene,camera);
      if (interactive) drawOverlay(now,delta);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    restartEntrance() {
      entranceTime = reduced.matches ? 3 : 0;
      entranceDone = reduced.matches;
      hovering = false; cardHover = false; keyboardHold = false;
      pointerInside = false; lastHoverCube = null;
      shell.rotation.set(0,0,0);
      stage.dataset.cardVisible = 'false';
      overlay.style.opacity = '0';
      for (const cube of cubes) { cube.userData.pull=0; cube.userData.hoverScale=0; }
    },
    randomFrontCube(previous) {
      shell.updateMatrixWorld(true);
      const candidates=cubes.filter(c=>{
        const p=c.getWorldPosition(world);
        return c!==previous && p.z>.3 && p.z<1.8 && Math.abs(p.y)<1.65;
      });
      return candidates[Math.floor(Math.random()*candidates.length)] || cubes[0];
    },
  };
}
try { view=createGlobe(); }
catch (error) {
  host.classList.add('globe-fallback');
  overlay.remove();
  popup.replaceChildren(cards[0].cloneNode(true));
  stage.classList.add('request-static');
  console.warn('Demand globe unavailable:',error);
}
new IntersectionObserver(([entry])=>{
  const wasVisible = visible;
  visible = entry.isIntersecting;
  if (visible && !wasVisible) view?.restartEntrance();
}, {threshold:0}).observe(stage);
