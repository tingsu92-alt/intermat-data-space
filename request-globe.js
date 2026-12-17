import * as THREE from 'three';
import { RoundedBoxGeometry } from './hero-motion/vendor/RoundedBoxGeometry.js';

const section = document.querySelector('#requests');
const host = section.querySelector('.request-globe');
const popup = section.querySelector('.request-popup');
const picker = section.querySelector('.request-picker');
const source = section.querySelector('.request-rail');
const titles = new Set();
const cards = [...source.querySelectorAll('article')].filter(card => {
  const title = card.querySelector('h3').textContent;
  if (titles.has(title)) return false;
  titles.add(title);
  return true;
});
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let selected = -1;
let selectedCube = null;
let manual = false;
let visible = false;
let nextAt = 0;
let view;

const choices = cards.map((card, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = String(index + 1);
  button.setAttribute('aria-label', card.querySelector('h3').textContent);
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => selectManually(index));
  picker.append(button);
  return button;
});

function showRequest(index, cube) {
  selected = index;
  selectedCube = cube ?? null;
  choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  const card = cards[index].cloneNode(true);
  card.querySelector('img').loading = 'eager';
  popup.replaceChildren(card);
  if (!reduced.matches) {
    const box = popup.getBoundingClientRect();
    const origin = cube && view?.screenPosition(cube);
    const x = origin ? origin.x - box.left - box.width / 2 : -36;
    const y = origin ? origin.y - box.top - box.height / 2 : 16;
    card.animate([
      { opacity: 0, transform: `translate(${x}px, ${y}px) scale(.12)` },
      { opacity: 1, transform: 'translate(0, 0) scale(1)' },
    ], { duration: 480, easing: 'cubic-bezier(.2,.75,.3,1)' });
  }
}

function selectManually(index, cube) {
  manual = true;
  showRequest(index, cube ?? view?.frontCube(index));
}

function cycle() {
  if (manual || !visible) return;
  const index = (selected + 1) % cards.length;
  showRequest(index, view?.frontCube(index));
  nextAt = performance.now() + 3000;
}

function createGlobe() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 60);
  camera.position.z = 10;
  const shell = new THREE.Group();
  scene.add(shell, new THREE.HemisphereLight(0xc4ddff, 0x313071, 2.25));
  for (const [color, intensity, x, y, z] of [
    [0x71baff, 4, -3, 4, 5], [0xbc8cff, 3.5, 4, 0, 2], [0x60e7ff, 3, 0, -3, -4],
  ]) {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(x, y, z);
    scene.add(light);
  }

  const geometry = new RoundedBoxGeometry(.34, .34, .34, 2, .045);
  const cubes = [];
  const count = 150;
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + .5) * 2 / count;
    const radius = Math.sqrt(1 - y * y);
    const theta = i * Math.PI * (3 - Math.sqrt(5));
    const normal = new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(.55 + (i % 11) * .012, .76, .43),
      metalness: .33, roughness: .32, emissive: 0x399dff, emissiveIntensity: .045,
    });
    const cube = new THREE.Mesh(geometry, material);
    cube.position.copy(normal).multiplyScalar(2.25);
    cube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    cube.userData.request = i % cards.length;
    cube.userData.normal = normal;
    shell.add(cube);
    cubes.push(cube);
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const world = new THREE.Vector3();
  function hit(event) {
    const box = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(cubes, false)[0]?.object;
  }
  host.addEventListener('click', event => {
    const cube = hit(event);
    if (cube) selectManually(cube.userData.request, cube);
  });
  host.addEventListener('pointermove', event => {
    host.style.cursor = hit(event) ? 'pointer' : '';
  });

  function resize() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = Math.max(9.4, 8.6 / camera.aspect);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  new ResizeObserver(resize).observe(host);
  resize();

  let previousTime = 0;
  function frame(now) {
    const delta = previousTime ? Math.min((now - previousTime) / 1000, .05) : 0;
    previousTime = now;
    if (visible) {
      if (!reduced.matches) {
        shell.rotation.y += delta * (manual ? .07 : .24);
        shell.rotation.x = Math.sin(now * .0006) * .13;
      }
      for (const cube of cubes) {
        const active = cube === selectedCube;
        const pulse = active && !reduced.matches ? .5 + .5 * Math.sin(now * .006) : 0;
        cube.material.emissiveIntensity = active ? .85 + pulse * .65 : .045;
        cube.position.copy(cube.userData.normal).multiplyScalar(2.25 + (active ? .16 + pulse * .12 : 0));
      }
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    frontCube(index) {
      shell.updateMatrixWorld(true);
      let best;
      let depth = -Infinity;
      for (const cube of cubes) {
        if (cube.userData.request !== index) continue;
        const z = cube.getWorldPosition(world).z;
        if (z > depth) { best = cube; depth = z; }
      }
      return best;
    },
    screenPosition(cube) {
      const box = host.getBoundingClientRect();
      cube.getWorldPosition(world).project(camera);
      return { x: box.left + (world.x + 1) * box.width / 2, y: box.top + (1 - world.y) * box.height / 2 };
    },
  };
}

try {
  view = createGlobe();
} catch {
  host.classList.add('globe-fallback');
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (!visible || manual) return;
  if (selected < 0) cycle();
  else nextAt = performance.now() + 3000;
}, { threshold: .25 }).observe(section.querySelector('.request-stage'));
setInterval(() => {
  if (!document.hidden && visible && !manual && performance.now() >= nextAt) cycle();
}, 100);
