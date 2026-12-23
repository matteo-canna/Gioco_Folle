import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ACCOUNT_KEYS } from '../src/progression/accounts';
import { disposeObjectTree, markShared } from '../src/ui/three/dispose';
import { dioramaData, hasDiorama, loadDiorama } from '../src/ui/three/diorama';

describe('controlli audit priorità 1', () => {
  it('include le preferenze recenti di Lago nelle chiavi account', () => {
    expect(ACCOUNT_KEYS).toContain('sdrogopoli-lago-opzioni');
    expect(ACCOUNT_KEYS).toContain('sdrogopoli-lago-ultra');
  });

  it('disposeObjectTree libera risorse di istanza e preserva quelle condivise', () => {
    const root = new THREE.Group();
    const ownGeo = new THREE.BoxGeometry(1, 1, 1);
    const ownTex = new THREE.Texture();
    const ownMat = new THREE.MeshStandardMaterial({ map: ownTex });
    const sharedGeo = markShared(new THREE.BoxGeometry(1, 1, 1));
    const sharedTex = markShared(new THREE.Texture());
    const sharedMat = markShared(new THREE.MeshStandardMaterial({ map: sharedTex }));

    const spies = {
      ownGeo: vi.spyOn(ownGeo, 'dispose'),
      ownMat: vi.spyOn(ownMat, 'dispose'),
      ownTex: vi.spyOn(ownTex, 'dispose'),
      sharedGeo: vi.spyOn(sharedGeo, 'dispose'),
      sharedMat: vi.spyOn(sharedMat, 'dispose'),
      sharedTex: vi.spyOn(sharedTex, 'dispose'),
    };

    root.add(new THREE.Mesh(ownGeo, ownMat));
    root.add(new THREE.Mesh(sharedGeo, sharedMat));

    disposeObjectTree(root);

    expect(spies.ownGeo).toHaveBeenCalledTimes(1);
    expect(spies.ownMat).toHaveBeenCalledTimes(1);
    expect(spies.ownTex).toHaveBeenCalledTimes(1);
    expect(spies.sharedGeo).not.toHaveBeenCalled();
    expect(spies.sharedMat).not.toHaveBeenCalled();
    expect(spies.sharedTex).not.toHaveBeenCalled();
  });

  it('carica dinamicamente i diorami 3D supportati e ignora quelli assenti', async () => {
    expect(hasDiorama('lago')).toBe(true);
    expect(hasDiorama('alpi')).toBe(true);
    expect(hasDiorama('venti')).toBe(true);
    expect(hasDiorama('citta')).toBe(false);
    const lago = await loadDiorama('lago');
    expect(lago).not.toBeNull();
    expect(dioramaData('lago')).toBe(lago);
    expect(await loadDiorama('citta')).toBeNull();
  });
});
