import { metalPalette, metalEnvironment } from './metallic-studio.js?v=homepage-globes-20261221-v2';
import * as THREE from 'three';
import { RoundedBoxGeometry } from './hero-motion/vendor/RoundedBoxGeometry.js';

const host = document.querySelector('#orb');
const hero = document.querySelector('#top');
hero.prepend(host);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clock = new THREE.Clock();
const { clamp, damp, smootherstep } = THREE.MathUtils;

function reflections(renderer) { return metalEnvironment(renderer); }

function brightMetal(tone = '#ffffff') {
  return new THREE.MeshPhysicalMaterial({
    color: tone, metalness: .9, roughness: .24,
    envMapIntensity: 1.9, clearcoat: .35, clearcoatRoughness: .16,
    emissive: 0x252631, emissiveIntensity: .015,
  });
}
function buildGlobe() {
  const radius = 3.1;
  const lattice = [];
  const count = 340;
  const goldenAngle = Math.PI*(3-Math.sqrt(5));
  for (let i=0;i<count;i++) {
    const y=1-2*(i+.5)/count;
    const ring=Math.sqrt(1-y*y);
    const angle=i*goldenAngle;
    const depth=radius + .065*Math.sin(i*17.31)+.035*Math.cos(i*9.7);
    lattice.push(new THREE.Vector3(Math.cos(angle)*ring,y,Math.sin(angle)*ring).multiplyScalar(depth));
  }
  const body = new THREE.InstancedMesh(
    new RoundedBoxGeometry(.391, .391, .391, 2, .055),
    brightMetal('#ffffff', true),
    lattice.length,
  );
  body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  body.frustumCulled = false;

  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  const cells = lattice.map((point, index) => {
    const seed = (1 + Math.sin(index * 17.637)) / 2;
    color.setHex(metalPalette[(index * 13 + Math.floor(index / 7)) % metalPalette.length]);

    body.setColorAt(index, color);
    const scatter = new THREE.Vector3(
      Math.sin(index * 43.29), Math.cos(index * 27.51), Math.sin(index * 19.17 + 2),
    ).multiplyScalar(.83);
    return { point, seed, scatter };
  });

  function shape(time, burst) {
    cells.forEach(({ point, seed, scatter }, index) => {
      const expansion = burst * (.34 + seed * .72);
      transform.position.copy(point).multiplyScalar(1 + expansion).addScaledVector(scatter, burst);
      transform.rotation.set(.045*Math.sin(index*7.3)+burst * seed * 1.1, .055*Math.cos(index*4.1)+burst * scatter.x, .04*Math.sin(index*5.7)+burst * Math.sin(index + time) * .55);
      transform.scale.setScalar((.95+.06*seed)*(1 - .28 * burst));
      transform.updateMatrix();
      body.setMatrixAt(index, transform.matrix);
    });
    body.instanceMatrix.needsUpdate = true;
  }
  shape(0, 0);
  return { body, shape };
}

function addFlow(curve, color, speed, offset, scene, packetCount = 1) {
  const tone = new THREE.Color(color);
  const haloTone = tone.clone().multiplyScalar(.82);
  const group = new THREE.Group();
  for (const [radius, opacity] of [[.012, 1.0], [.028, .07]]) {
    const geometry = new THREE.TubeGeometry(curve, 130, radius, 6, false);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        time: { value: 0 }, tint: { value: radius > .02 ? haloTone : tone },
        speed: { value: speed }, offset: { value: offset }, opacity: { value: opacity },
        packetCount: { value: packetCount },
      },
      vertexShader: `
        varying vec2 pathUV;
        void main() { pathUV = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        varying vec2 pathUV;
        uniform float time, speed, offset, opacity, packetCount;
        uniform vec3 tint;
        void main() {
          float along = pathUV.x;
          float head = fract(time * speed + offset);
          float trail = fract((head - along) * packetCount + 1.0);
          float distanceToHead = min(trail, 1.0 - trail);
          float glint = exp(-distanceToHead * distanceToHead * 1750.0);
          float tail = exp(-trail * 18.0) * (1.0 - smoothstep(.10, .27, trail));
          float pulse = max(glint, tail * .72);
          float fade = packetCount > 1.0 ? .10 : .19;
          float edge = smoothstep(0.0, fade, along) * (1.0 - smoothstep(1.0 - fade, 1.0, along));
          gl_FragColor = vec4(mix(tint, vec3(.9,.96,1.0), pulse * .72), (mix(.12,.22,step(1.5,packetCount)) + pulse * .82) * edge * opacity);
          #include <colorspace_fragment>
        }
      `,
    });
    group.add(new THREE.Mesh(geometry, material));
  }
  scene.add(group);
  return group;
}

function makeBeaconTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(.1, 'rgba(255,255,255,.85)');
  glow.addColorStop(.26, 'rgba(255,255,255,.27)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function createLightField() {
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      focus: { value: new THREE.Vector2(.705, .53) },
      width: { value: 1 },
      time: { value: 0 },
      energy: { value: 0 },
    },
    vertexShader: `
      varying vec2 fieldUV;
      void main() {
        fieldUV = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec2 focus;
      uniform float width, time, energy;
      varying vec2 fieldUV;

      float panel(vec2 p, float left, float right, float top, float slope) {
        float sides = smoothstep(left - .02, left + .02, p.x)
          * (1.0 - smoothstep(right - .025, right + .025, p.x));
        return sides * (1.0 - smoothstep(top - .026, top + .026, p.y - slope * (p.x - left)));
      }

      void main() {
        vec2 uv = fieldUV;
        float phase = uv.x * width / 7.5;
        float refraction = sin(phase * 6.2831853);
        float glint = pow(.5 + .5 * cos((phase - .19) * 6.2831853), 7.0);
        vec2 glass = uv + vec2(refraction * .013, refraction * .006);

        float topLight = smoothstep(.04, .99, uv.y + .16 * uv.x);
        vec3 field = mix(vec3(.013, .020, .022), vec3(.247, .339, .405), topLight);
        float drift = .013 * sin(time * .20);
        float backPanel = panel(glass, .23 + drift, .73 + drift, .97, -.22);
        float frontPanel = panel(glass, .37 + drift, .66 + drift, .67, .43);
        float sidePanel = panel(glass, .69, .98, .47, -.28);
        field = mix(field, vec3(.228, .333, .377), backPanel * topLight * .55);
        field = mix(field, vec3(.015, .045, .051), frontPanel * .76);
        field = mix(field, vec3(.035, .086, .10), sidePanel * .64);

        float ribStrength = (.18 + .82 * max(backPanel, sidePanel))
          * smoothstep(.01, .24, uv.y);
        field *= 1.0 + ribStrength * (.36 * glint - .21 * refraction);
        field += vec3(.032, .049, .059) * glint * ribStrength;
        float reflection = exp(-25.0 * abs(glass.y - (.22 + .19 * glass.x)));
        field += vec3(.050, .027, .012) * reflection * backPanel;

        vec2 offset = (uv - focus) * vec2(1.4, 1.0);
        field += vec3(.028, .042, .050) * exp(-dot(offset, offset) * 11.0) * (.55 + energy * .45);
        float copyShade = .50 + .50 * smoothstep(.18, .64, uv.x);
        field *= mix(1.0, copyShade, smoothstep(.04, .40, uv.y));
        field = mix(vec3(.019, .013, .013), field, smoothstep(.0, .32, uv.y));
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453) - .5;
        field += grain * .0025;
        gl_FragColor = vec4(field, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -100;
  return backdrop;
}

function start() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const backdrop = createLightField();
  scene.add(backdrop);
  scene.environment = reflections(renderer);
  scene.add(new THREE.HemisphereLight(0xe5edf5, 0x20202a, .75));
  for (const [tone,power,x,y,z] of [
    [0xfff4e8,1.8,-3,4,5], [0xc9dfef,1.25,4,0,2], [0xe7b689,.8,0,-3,-4],
  ]) {
    const light = new THREE.DirectionalLight(tone,power);
    light.position.set(x,y,z); scene.add(light);
  }
  const camera = new THREE.PerspectiveCamera(37, 1, .1, 70);
  const sculpture = new THREE.Group();
  scene.add(sculpture);
  const { body, shape } = buildGlobe();
  sculpture.add(body);

  const floatingGeometry = new RoundedBoxGeometry(1, 1, 1, 3, .10);
  const floatingBlocks = [
    { tone: '#f0bb8c', edge: 43, depth: -.55, phase: .35, x: .17, y: .48 },
    { tone: '#e0dce9', edge: 27, depth: -1.8, phase: 2.1, x: .77, y: .30 },
    { tone: '#f5f7fa', edge: 57, depth: .72, phase: 4.3, x: .46, y: .52 },
  ].map((style) => {
    const mesh = new THREE.Mesh(floatingGeometry, brightMetal(style.tone));
    scene.add(mesh);
    return { ...style, mesh, anchorX: 0, anchorY: 0, size: 1 };
  });

  const beaconTexture = makeBeaconTexture();
  const innerGlow = [
    { position: [0, 0, 0], color: '#abc7ff', size: 5.1, opacity: .61 },
    { position: [-1.1, .86, .38], color: '#68daff', size: 2.7, opacity: .55 },
    { position: [.71, -.66, -.42], color: '#cc91ff', size: 3.0, opacity: .53 },
  ].map(({ position, color, size, opacity }) => {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: beaconTexture, color, opacity, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.scale.setScalar(size);
    glow.position.set(...position);
    sculpture.add(glow);
    return { glow, opacity };
  });
  // Half-pitch anchors run along gaps in the metal lattice.
  const internalPaths = [
    [[-2.64,1.20,.24],[-1.68,1.20,.24],[-.72,1.20,.72],[.72,1.20,1.68],[1.68,1.20,1.68]],
    [[-1.68,-1.68,1.20],[-.72,-1.68,1.20],[.24,-1.68,1.68],[1.68,-1.20,1.68],[2.64,-.72,.72]],
    [[.24,-2.64,-.72],[.24,-1.68,-.72],[.24,-.72,.24],[.24,.72,1.20],[.24,2.64,.72]],
    [[1.20,1.68,-1.68],[1.20,.72,-1.68],[1.20,.24,-.72],[1.20,-.72,.72],[1.20,-1.68,1.68]],
    [[-1.68,1.68,-1.20],[-1.68,.72,-1.20],[-1.68,.24,-.24],[-1.20,-.72,.72],[-1.20,-1.68,1.68]],
    [[-2.64,.24,-.72],[-1.68,.24,-.72],[-.72,.24,-.24],[.72,.24,.72],[2.64,.24,1.20]],
    [[-.72,2.64,.72],[-.72,1.68,1.20],[-.72,.72,1.68],[-.72,-.72,2.16],[-.72,-1.68,1.68]],
    [[-.72,-1.20,2.64],[.24,-1.20,2.64],[1.20,-.24,2.16],[1.68,.72,1.68],[1.68,1.68,1.20]],
    [[-2.16,-.72,1.20],[-1.20,-.72,.24],[-.24,-.72,-.72],[.72,-.72,-1.20],[2.16,-.72,-1.20]],
  ];
  const internalTones = ['#a4edff', '#b6c9ff', '#d2adff', '#74dcff'];
  const internalFlows = internalPaths.map((points, index) => {
    const route = index % 2 === 0 ? points : points.toReversed();
    return addFlow(
      new THREE.CatmullRomCurve3(route.map(point => new THREE.Vector3(...point))),
      internalTones[index % internalTones.length], .18 + (index % 5) * .034,
      (index * .237) % 1, sculpture, 2,
    );
  });

  const ribbons = new THREE.Group();
  scene.add(ribbons);
  class OrbitArc extends THREE.Curve {
    constructor({ radius, tilt, start, sweep, depth }) {
      super();
      this.radius = radius;
      this.rotation = new THREE.Euler(...tilt);
      this.start = start;
      this.sweep = sweep;
      this.depth = depth;
    }

    getPoint(t, target = new THREE.Vector3()) {
      const angle = this.start + t * this.sweep;
      const swell = Math.sin(t * Math.PI) * .16;
      target.set((this.radius + swell) * Math.cos(angle), 0, this.depth * Math.sin(angle));
      return target.applyEuler(this.rotation);
    }
  }

  const arcs = [
    { radius: 4.25, depth: 3.66, tilt: [.32, -.12, -.38], start: -.20, sweep: 5.53 },
    { radius: 4.33, depth: 3.95, tilt: [.88, .16, .47], start: -.88, sweep: 5.21 },
    { radius: 4.53, depth: 3.84, tilt: [.64, -.26, -.65], start: .19, sweep: 5.42 },
    { radius: 4.70, depth: 4.24, tilt: [.08, .20, .65], start: .89, sweep: 4.85 },
  ];
  const hues = ['#9fcaff','#7674ff','#c4dbff','#ad8cff','#73aaff'];
  const flows = arcs.map((arc, index) => addFlow(
    new OrbitArc(arc), hues[index], .10 + index * .016, index * .23, ribbons,
  ));

  const beacons = [
    [-4.4,1.7,2.5],[-3.2,-1.7,3.2],[-1.1,2.6,2.4],[.8,-1.05,3.65],
    [2,1.12,2.9],[3.75,2.03,2.12],[4.5,-1.4,2.2],[1.2,-2.98,1.8],
  ].map((point, index) => {
    const material = new THREE.SpriteMaterial({
      map: null, color: hues[index % hues.length], depthWrite: false,
      blending: THREE.AdditiveBlending, transparent: true,
    });
    const beacon = new THREE.Sprite(material);
    beacon.position.set(...point);
    ribbons.add(beacon);
    return beacon;
  });
  for (const beacon of beacons) beacon.material.map = beaconTexture;

  const pointer = new THREE.Vector2();
  const pick = new THREE.Vector2();
  const orbRay = new THREE.Raycaster();
  const orbBounds = new THREE.Sphere(new THREE.Vector3(), 1);
  const cornerRay = new THREE.Raycaster();
  const corner = new THREE.Vector2();
  const placementPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1));
  const heading = hero.querySelector('h1');
  const menu = hero.querySelector('.header-spacer');
  let pointerPresent = false;
  let cameraWidth = 1;
  let cameraHeight = 1;
  let compact = false;
  let compositionY = null;
  let time = 0;
  let burst = 0;
  let burstFrom = 0;
  let burstTo = 0;
  let burstStart = 0;
  let previousBurst = 0;
  let tiltX = 0;
  let tiltY = 0;
  let needsFrame = true;
  let stage = null;
  let nextStage = 'hero';
  function fitFloatingBlocks() {
    const heroTop = hero.getBoundingClientRect().top;
    const titleBox = heading.getBoundingClientRect();
    const upperStart = menu.getBoundingClientRect().bottom - heroTop + 8;
    const titleTop = titleBox.top - heroTop;
    const titleBottom = titleBox.bottom - heroTop;
    const lowerEnd = Math.min(hero.clientHeight, cameraHeight) - 24;
    floatingBlocks.forEach((block, index) => {
      const above = index < 2 && !compact;
      const start = above ? upperStart : titleBottom + 12;
      const end = above ? titleTop - 10 : lowerEnd;
      const clearance = Math.max(15, end - start);
      const edge = Math.min(block.edge * (compact ? .58 : 1), clearance * .41);
      block.anchorX = compact
        ? cameraWidth * [.086, .22, .12][index]
        : titleBox.left + titleBox.width * block.x;
      block.anchorY = compact
        ? start + clearance * [.21, .59, .80][index]
        : start + clearance * block.y;
      const worldHeight = 2 * (camera.position.z - block.depth) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      block.size = edge * worldHeight / cameraHeight;
    });
  }

  function resize() {
    cameraWidth = host.clientWidth;
    cameraHeight = host.clientHeight;
    compact = cameraWidth <= 690;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.setSize(cameraWidth, cameraHeight, false);
    camera.aspect = cameraWidth / cameraHeight;
    camera.position.z = compact ? 18.2 : 15.2;
    compositionY = (compact ? Math.min(hero.clientHeight * .57, cameraHeight * .60) : Math.min(hero.clientHeight * .47, cameraHeight * .48)) + 60;
    camera.setViewOffset(cameraWidth, cameraHeight, compact ? 0 : -cameraWidth * .205, cameraHeight * .5 - compositionY, cameraWidth, cameraHeight);
    camera.updateProjectionMatrix();
    fitFloatingBlocks();
    needsFrame = true;
  }
  const viewResize = new ResizeObserver(resize);
  viewResize.observe(host);
  resize();

  function updatePointer(event) {
    if (event.pointerType === 'touch') return;
    pointerPresent = !event.target.closest('a, button, input, dialog');
    const bounds = host.getBoundingClientRect();
    pointer.set(
      clamp((event.clientX - bounds.left) / cameraWidth - .5, -.5, .5),
      clamp((event.clientY - bounds.top) / cameraHeight - .5, -.5, .5),
    );
  }
  function updateStage() {
    const threshold = innerHeight * .48;
    const next = hero.getBoundingClientRect().bottom > threshold ? 'hero' : 'still';
    if (next !== nextStage) {
      nextStage = next;
      needsFrame = true;
    }
  }
  window.addEventListener('scroll', updateStage, { passive: true });
  window.addEventListener('resize', updateStage);
  updateStage();

  window.addEventListener('pointermove', updatePointer, { passive: true });
  function releasePointer() {
    pointerPresent = false;
    pointer.set(0, 0);
  }
  window.addEventListener('pointerout', (event) => {
    if (!event.relatedTarget) releasePointer();
  });
  window.addEventListener('blur', releasePointer);

  renderer.setAnimationLoop((now) => {
    const dt = Math.min(clock.getDelta(), .05);
    const quiet = reduced.matches;
    if (nextStage !== stage) {
      if (nextStage === 'still') {
        previousBurst = -1;
        burst = burstTo = burstFrom = 0;
      }
      stage = nextStage;
      host.dataset.stage = stage;
    }
    const animating = !quiet && stage !== 'still';
    if (!animating && !needsFrame) return;
    needsFrame = false;
    if (animating) time += dt;
    tiltX = animating ? damp(tiltX, pointer.y, 5, dt) : tiltX;
    tiltY = animating ? damp(tiltY, pointer.x, 5, dt) : tiltY;
    const entryY = compact ? Math.min(hero.clientHeight * .57, cameraHeight * .60) : Math.min(hero.clientHeight * .47, cameraHeight * .48);
    const goalY = entryY + 60;
    compositionY = animating ? damp(compositionY, goalY, 6, dt) : goalY;
    camera.setViewOffset(cameraWidth, cameraHeight, compact ? 0 : -cameraWidth * .205, cameraHeight * .5 - compositionY, cameraWidth, cameraHeight);
    const heroFit = Math.min(1, hero.clientHeight / cameraHeight);
    const globeScale = (compact ? .646 : .988) * heroFit;
    orbBounds.radius = 3.22 * globeScale;
    pick.set(pointer.x * 2, -pointer.y * 2);
    camera.updateMatrixWorld();
    orbRay.setFromCamera(pick, camera);
    const hover = animating && pointerPresent && orbRay.ray.intersectsSphere(orbBounds);
    const nextBurst = hover ? 1 : 0;
    if (nextBurst !== burstTo) {
      burstFrom = burst;
      burstTo = nextBurst;
      burstStart = now;
    }
    const burstDuration = burstTo ? 300 : 690;
    const burstProgress = smootherstep((now - burstStart) / burstDuration, 0, 1);
    burst = animating ? THREE.MathUtils.lerp(burstFrom, burstTo, burstProgress) : 0;
    host.toggleAttribute('data-bursting', burst > .06);
    host.toggleAttribute('data-metrics-hidden', hover || burst > .002);
    host.toggleAttribute('data-orb-hover', hover);
    sculpture.rotation.set(.35 + tiltX * .58, -.39 + time * .19 + tiltY * .8, -.27);
    sculpture.scale.setScalar(globeScale * (1 - .11 * burst));
    ribbons.scale.setScalar((compact ? .65 : 1) * Math.sqrt(heroFit));
    ribbons.rotation.z = -.09 + tiltY * .13;
    if (Math.abs(previousBurst - burst) > .002 || previousBurst === -1) {
      shape(time, burst);
      previousBurst = burst;
    }
    const innerGlowIntensity = THREE.MathUtils.lerp(1, .36, burst);
    for (const { glow, opacity } of innerGlow) glow.material.opacity = opacity * innerGlowIntensity;
    [...flows, ...internalFlows].forEach(flow => flow.children.forEach(mesh => { mesh.material.uniforms.time.value = time; }));
    beacons.forEach((beacon, index) => {
      const pulse = .44 + .56 * (.5 + .5 * Math.sin(time * (1.25 + index * .08) + index * 2.4)) ** 2;
      beacon.scale.setScalar(.16 + pulse * .50);
      beacon.material.opacity = .32 + pulse * .67;
    });
    for (const block of floatingBlocks) {
      if (!block.mesh.visible) continue;
      const drift = quiet ? 0 : time;
      const spreadX = [-22, 23, -13][floatingBlocks.indexOf(block)] * burst;
      const x = block.anchorX + spreadX + 8 * Math.sin(drift * .61 + block.phase);
      const spreadY = [-16, -19, 22][floatingBlocks.indexOf(block)] * burst;
      const y = block.anchorY + spreadY + 7 * Math.cos(drift * .78 + block.phase);
      corner.set(2 * x / cameraWidth - 1, 1 - 2 * y / cameraHeight);
      cornerRay.setFromCamera(corner, camera);
      placementPlane.constant = -block.depth;
      cornerRay.ray.intersectPlane(placementPlane, block.mesh.position);
      block.mesh.scale.setScalar(block.size);
      block.mesh.rotation.set(.35 + block.phase * .21 + drift * .15, -.42 + drift * .24, -.1 + Math.sin(drift * .48 + block.phase) * .30);
    }
    const lighting = backdrop.material.uniforms;
    lighting.focus.value.set(compact ? .50 : .705, 1 - compositionY / cameraHeight);
    lighting.width.value = cameraWidth;
    lighting.time.value = time;
    lighting.energy.value = burst;
    renderer.render(scene, camera);
  });
}
try {
  start();
} catch (error) {
  console.error(error);
  host.classList.add('orb-fallback');
}
