import * as THREE from 'three';

type SharedItem = THREE.BufferGeometry | THREE.Material | THREE.Texture;

// Contrassegna una risorsa condivisa a livello di modulo (cache/singleton): disposeObjectTree la salta.
export function markShared<T extends SharedItem>(item: T): T {
  item.userData = { ...item.userData, shared: true };
  return item;
}

const TEX_KEYS = ['map', 'aoMap', 'bumpMap', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'alphaMap'] as const;

// Libera geometrie, materiali e texture non condivisi dentro un albero Three.js.
export function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  const instanced: THREE.InstancedMesh[] = [];

  root.traverse((obj) => {
    const anyObj = obj as THREE.Mesh & THREE.Points & THREE.Line & THREE.Sprite & THREE.InstancedMesh;
    if (anyObj.isInstancedMesh) instanced.push(anyObj);
    if (anyObj.geometry && !anyObj.geometry.userData?.shared) geos.add(anyObj.geometry);
    const list = Array.isArray(anyObj.material) ? anyObj.material : anyObj.material ? [anyObj.material] : [];
    for (const mat of list) {
      if (!mat || mat.userData?.shared) continue;
      mats.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const key of TEX_KEYS) {
        const tex = record[key];
        if (tex instanceof THREE.Texture && !tex.userData?.shared) texs.add(tex);
      }
    }
  });

  for (const m of instanced) m.dispose();
  for (const t of texs) t.dispose();
  for (const m of mats) m.dispose();
  for (const g of geos) g.dispose();
}
