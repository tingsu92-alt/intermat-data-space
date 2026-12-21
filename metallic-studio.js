import * as THREE from 'three';

// Shared silver-alloy bases; category identity is retained independently of color.
export const metalPalette = [0xf0bb8c, 0xe0dce9, 0xf5f7fa, 0xe6e2d8, 0xd8e5f1];
export function metalEnvironment(renderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#11151e');
  const panels = [
    [[-3, 5, 4], [1.0, 6], '#fff5e8', 6],
    [[5, 0, 4], [.55, 5], '#bbdef2', 4.5],
    [[3, 2, -4], [1.0, 5], '#c1b7da', 3.4],
    [[-5, 1, -1], [.45, 5], '#e3b281', 4.2],
    [[0, -4, 3], [5, 1.2], '#a7b5cf', 1.6],
    [[0, 3, 5], [5, 2], '#e8edf5', 2.0],
  ];
  for (const [position, size, tone, power] of panels) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(...size),new THREE.MeshBasicMaterial({color:new THREE.Color(tone).multiplyScalar(power)}));
    panel.position.set(...position); panel.lookAt(0,0,0); studio.add(panel);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(studio,.02,.1,25).texture;
  pmrem.dispose();
  for (const panel of studio.children) { panel.geometry.dispose();panel.material.dispose(); }
  return texture;
}
