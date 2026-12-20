import * as THREE from 'three';

// Keep the near edge of passed objects from sweeping across the lens.
// Protect the runner first, then fade the whole assembly behind their back.
export const chaseSubject = new THREE.Vector3();
const shared = new WeakMap();
export function passCamera(root) {
  root.traverse(part => {
    if (!part.isMesh) return;
    const source = part.material;
    if (!shared.has(source)) {
      const material = source.clone();
      material.transparent = true;
      material.depthWrite = source.depthWrite;
      material.customProgramCacheKey = () => 'chase-window-v1';
      material.onBeforeCompile = shader => {
        shader.uniforms.chaseSubject = { value: chaseSubject };
        shader.vertexShader = 'varying vec3 vChasePoint;\n' + shader.vertexShader.replace(
          '#include <project_vertex>', '#include <project_vertex>\nvChasePoint = mvPosition.xyz;');
        shader.fragmentShader = 'uniform vec3 chaseSubject; varying vec3 vChasePoint;\n' +
          shader.fragmentShader.replace('#include <opaque_fragment>', `
            #include <opaque_fragment>
            vec3 subject = (viewMatrix * vec4(chaseSubject, 1.0)).xyz;
            vec2 delta = vChasePoint.xy * (subject.z / min(-.01, vChasePoint.z)) - subject.xy;
            float overlap = 1.0 - smoothstep(1.65, 3.9, length(delta * vec2(1.0, .89)));
            float between = smoothstep(.1, 2.7, vChasePoint.z - subject.z);
            float trailing = 1.0 - smoothstep(.65, 5.4, vChasePoint.z - subject.z);
            gl_FragColor.a *= (1.0 - overlap * between) * trailing * smoothstep(.38, 3.2, -vChasePoint.z);
            if (gl_FragColor.a < .005) discard;
          `);
      };
      shared.set(source, material);
    }
    part.material = shared.get(source);
  });
}
