import * as THREE from 'three';
import { RoundedBoxGeometry } from './hero-motion/vendor/RoundedBoxGeometry.js';

const host = document.querySelector('#orb');
const hero = document.querySelector('#top');
const footer = document.querySelector('#contact');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clock = new THREE.Clock();
const { clamp, damp, smootherstep } = THREE.MathUtils;

function reflections(renderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#27305b');
  const panels = [
    [[-3, 5, 4], [6, 3], '#eff6ff', 5.6],
    [[5, 0, 4], [2.4, 5], '#94bdff', 4.5],
    [[3, 2, -4], [5, 4], '#987bff', 6.3],
    [[-5, 1, -1], [2, 5], '#527bff', 6.2],
    [[0, -4, 3], [7, 2], '#687bdb', 2.0],
  ];
  for (const [position, size, tone, intensity] of panels) {
    const light = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(tone).multiplyScalar(intensity) }),
    );
    light.position.set(...position);
    light.lookAt(0, 0, 0);
    studio.add(light);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const result = pmrem.fromScene(studio, .033, .1, 25);
  pmrem.dispose();
  for (const light of studio.children) {
    light.geometry.dispose();
    light.material.dispose();
  }
  return result.texture;
}

function buildGlobe() {
  const pitch = .48;
  const radius = 3.1;
  const lattice = [];
  for (let x = -7; x <= 7; x++) {
    for (let y = -7; y <= 7; y++) {
      for (let z = -7; z <= 7; z++) {
        const point = new THREE.Vector3(x * pitch, y * pitch, z * pitch);
        if (point.length() <= radius && point.length() >= radius - pitch * 1.13) lattice.push(point);
      }
    }
  }
  const body = new THREE.InstancedMesh(
    new RoundedBoxGeometry(.391, .391, .391, 2, .055),
    new THREE.MeshPhysicalMaterial({ metalness: .94, roughness: .25, color: '#e4edff', envMapIntensity: 1.17 }),
    lattice.length,
  );
  body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  body.frustumCulled = false;
  const silver = new THREE.Color('#bdcee9');
  const tint = new THREE.Color();
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  const cells = lattice.map((point, index) => {
    const seed = (1 + Math.sin(index * 17.637)) / 2;
    const blend = clamp(.5 + (point.x * .46 + point.y * .56 - point.z * .39) / (2 * radius), 0, 1);
    const hue = .47 + smootherstep(blend, 0, 1) * .37;
    tint.setHSL(hue, .78, .65, THREE.SRGBColorSpace);
    color.copy(silver).lerp(tint, .69 + .19 * seed);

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
      transform.rotation.set(burst * seed * 1.1, burst * scatter.x, burst * Math.sin(index + time) * .55);
      transform.scale.setScalar(1 - .28 * burst);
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
  for (const [radius, opacity] of [[.014, .96], [.045, .14]]) {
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
      aspect: { value: 1 },
      frameScale: { value: 1 },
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
      uniform float aspect, frameScale, time, energy;
      varying vec2 fieldUV;

      vec2 rotateField(vec2 p, float angle) {
        float c = cos(angle);
        float s = sin(angle);
        return mat2(c, -s, s, c) * p;
      }

      float lightBand(vec2 p, vec2 axes, float angle, float phase, float sharpness) {
        vec2 q = rotateField(p, angle) / axes;
        float radius = length(q);
        float direction = atan(q.y, q.x);
        float crescent = pow(max(0.0, .5 + .5 * cos(direction - phase)), 3.5);
        float curvedRadius = radius + .06 * sin(direction * 2.0 + phase);
        float delta = curvedRadius - 1.0;
        float highlight = exp(-delta * delta * sharpness);
        float falloff = exp(-delta * delta * 36.0);
        return crescent * (.66 * highlight + .34 * falloff);
      }

      void main() {
        vec2 p = (fieldUV - focus) * vec2(aspect, 1.0) / frameScale;
        float halo = exp(-dot(p * vec2(1.05, 1.24), p * vec2(1.05, 1.24)) * 3.6);
        float cooling = exp(-dot(p - vec2(.27,-.19), p - vec2(.27,-.19)) * 5.5);
        float fill = exp(-dot(p - vec2(-.52, -.23), p - vec2(-.52, -.23)) * 2.3);
        float flicker = 1.0 + .10 * sin(time * .49);
        vec3 field = vec3(.0035,.010,.063);
        field += vec3(.007,.035,.137) * halo;
        field += vec3(.018,.012,.092) * cooling;
        field += vec3(.003,.011,.053) * fill;
        float reflection = lightBand(p + vec2(.095,.02), vec2(.61,.40), -.29, -1.13 + .07 * sin(time*.42), 1350.0);
        float indigo = lightBand(p - vec2(.14,.025), vec2(.59,.48), .52, -.54 + .06 * cos(time*.36), 1040.0);
        float bounce = lightBand(p + vec2(.13,.04), vec2(.49,.31), -.18, 1.76, 710.0);
        field += vec3(.010,.070,.270) * reflection * flicker;
        field += vec3(.050,.017,.190) * indigo * flicker;
        field += vec3(.005,.053,.195) * bounce;
        field += halo * energy * vec3(.006,.027,.092);
        float edge = smoothstep(.04,.60,fieldUV.x);
        field *= mix(.70, 1.0, edge);
        float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453) - .5;
        field += grain * .0012;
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
  renderer.toneMappingExposure = 1.05;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const backdrop = createLightField();
  scene.add(backdrop);
  scene.environment = reflections(renderer);
  const camera = new THREE.PerspectiveCamera(37, 1, .1, 70);
  const sculpture = new THREE.Group();
  scene.add(sculpture);
  const { body, shape } = buildGlobe();
  sculpture.add(body);

  const floatingGeometry = new RoundedBoxGeometry(1, 1, 1, 3, .10);
  const floatingBlocks = [
    { tone: '#8bbcff', edge: 43, depth: -.55, phase: .35, x: .17, y: .48 },
    { tone: '#b5a3f2', edge: 27, depth: -1.8, phase: 2.1, x: .77, y: .30 },
    { tone: '#97cde9', edge: 57, depth: .72, phase: 4.3, x: .46, y: .52 },
  ].map((style) => {
    const mesh = new THREE.Mesh(floatingGeometry, new THREE.MeshPhysicalMaterial({
      color: style.tone, metalness: .94, roughness: .28, envMapIntensity: 1.24,
    }));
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
    compositionY = (compact ? Math.min(hero.clientHeight * .57, cameraHeight * .60) : Math.min(hero.clientHeight * .47, cameraHeight * .48)) + 100;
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
    const next = footer.getBoundingClientRect().top < innerHeight * .77
      ? 'footer'
      : hero.getBoundingClientRect().bottom > threshold ? 'hero' : 'still';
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
    const goalY = (stage === 'footer' ? cameraHeight * .53 : entryY) + 100;
    compositionY = animating ? damp(compositionY, goalY, 6, dt) : goalY;
    camera.setViewOffset(cameraWidth, cameraHeight, compact ? 0 : -cameraWidth * .205, cameraHeight * .5 - compositionY, cameraWidth, cameraHeight);
    const heroFit = Math.min(1, hero.clientHeight / cameraHeight);
    const globeScale = (compact ? .68 : 1.04) * heroFit;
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
    for (const { glow, opacity } of innerGlow) glow.material.opacity = opacity * (1 + burst * .38);
    [...flows, ...internalFlows].forEach(flow => flow.children.forEach(mesh => { mesh.material.uniforms.time.value = time; }));
    beacons.forEach((beacon, index) => {
      const pulse = .44 + .56 * (.5 + .5 * Math.sin(time * (1.25 + index * .08) + index * 2.4)) ** 2;
      beacon.scale.setScalar(.16 + pulse * .50);
      beacon.material.opacity = .32 + pulse * .67;
    });
    for (const block of floatingBlocks) {
      block.mesh.visible = stage !== 'footer';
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
    lighting.aspect.value = cameraWidth / cameraHeight;
    lighting.frameScale.value = heroFit;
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
