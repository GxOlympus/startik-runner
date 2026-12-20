import * as THREE from 'three';

// Shared by the original course props and the special encounters.
export const obstacleMaterials = {
  pendulumChrome: new THREE.MeshPhysicalMaterial({
    color: 0xe1e9f4, roughness: .135, metalness: .98, clearcoat: .55,
    clearcoatRoughness: .09, envMapIntensity: 1.32
  }),
  obstacleGold: new THREE.MeshStandardMaterial({ color: 0xe8b84e, roughness: .24, metalness: .53 }),
  obstaclePearl: new THREE.MeshPhysicalMaterial({ color: 0x536d7b, roughness: 0.28, metalness: 0.38, clearcoat: 0.8 }),
  obstacleFrame: new THREE.MeshPhysicalMaterial({ color: 0x263344, roughness: 0.3, metalness: 0.68, anisotropy: 0.3, clearcoat: 0.48, clearcoatRoughness: .18 }),
  obstacleWindow: new THREE.MeshPhysicalMaterial({ color: 0x1e3b50, roughness: 0.19, metalness: 0.42, clearcoat: 1 }),
  obstacleRose: new THREE.MeshStandardMaterial({ color: 0xf6a4c7, emissive: 0xeb72ad, emissiveIntensity: 0.38, roughness: 0.28 }),
  obstacleCyan: new THREE.MeshStandardMaterial({ color: 0xa2f2eb, emissive: 0x59dcca, emissiveIntensity: 0.36, roughness: 0.28 }),
};
