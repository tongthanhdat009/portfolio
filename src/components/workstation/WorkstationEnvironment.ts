import * as THREE from "three";

/**
 * Generates a calibrated zero-download Dark Obsidian Studio PMREM environment map
 * tuned to the Quant Command Desk lighting geometry:
 *  - Cool twilight-blue left window bounce (metal & desk rim separation)
 *  - Warm 2800K indirect grazing bounce
 *  - Crisp tilted diagonal softbox in the ACTUAL (-X, +Y, -Z) reflected hemisphere of
 *    `PC_Glass_Side` (facing -X) so Scene 05 shows the sleek smoked-glass diagonal reflection
 *  - Front-right grazing metallic panel so `PC_Mesh_Front` gunmetal perforations read crisply
 */
export function createWorkstationEnvironment(renderer: THREE.WebGLRenderer): {
  texture: THREE.Texture;
  dispose: () => void;
} {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x05070b);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    colorHex: number,
    intensity: number,
    rollRad = 0
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    if (rollRad !== 0) {
      mesh.rotateZ(rollRad);
    }
    envScene.add(mesh);
    geometries.push(geo);
    materials.push(mat);
  };

  // Soft overhead studio ceiling diffuser (subtle chamfer catchlights on dial, keyboard, cooler)
  addPanel(11, 4.5, [0.4, 8.8, 2.0], [0, 0.3, 0], 0xd6e2f2, 1.15);

  // Cool twilight night window rim on far left
  addPanel(5.0, 8.5, [-9.5, 2.4, 0.5], [0, 0.3, 0], 0x7cb0e8, 1.55);

  // Warm 2800K indirect shelf/lamp bounce strip
  addPanel(9.0, 1.6, [-0.5, 4.0, -7.0], [0, 0.3, 0], 0xffbe7a, 1.25);

  // Sleek tilted diagonal specular softbox in the (-X, +Y, -Z) reflection hemisphere of PC_Glass_Side
  addPanel(2.0, 8.0, [-6.4, 1.6, -7.8], [1.0, 0.22, -0.08], 0xe2eefc, 3.1, 0.56);

  // Front-right grazing studio panel so PC perforated gunmetal front mesh catches crisp metallic relief
  addPanel(4.2, 5.5, [3.6, 1.8, 6.4], [1.0, 0.22, -0.05], 0xc6d6ea, 1.75);

  // Right rear subtle slate fill
  addPanel(4.5, 5.5, [8.8, 2.8, 3.2], [0.8, 0.25, 0], 0xaec2da, 0.95);

  // Dark floor bounce so brushed aluminum undersides never clip flat black
  addPanel(18, 18, [0, -6.0, 0], [0, 0, 0], 0x121822, 0.55);

  // Tighter sigma (0.016) preserves crisp diagonal reflection edge on smoked tempered glass
  const renderTarget = pmremGenerator.fromScene(envScene, 0.016);
  pmremGenerator.dispose();
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());

  return {
    texture: renderTarget.texture,
    dispose: () => {
      renderTarget.dispose();
    },
  };
}
