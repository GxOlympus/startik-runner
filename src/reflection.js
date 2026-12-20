import * as THREE from 'three';
import { roadHeight } from './path.mjs';

// A low-resolution silhouette is sufficient for the satin finish. Only the
// animated runner and car are drawn into the mask, without lights or shadows.
export function createReflection(runner, car) {
  for (const root of [runner, car]) root.traverse(part => part.layers.enable(1));
  const target = new THREE.WebGLRenderTarget(512, 384, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false
  });
  const mirror = new THREE.PerspectiveCamera();
  mirror.layers.set(1);
  const mask = new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, depthWrite: false });
  const normal = new THREE.Vector3(), forward = new THREE.Vector3();
  const uniforms = {
    reflectionMask: { value: target.texture },
    mirrorProjection: { value: new THREE.Matrix4() },
    contactPoint: { value: new THREE.Vector3() },
    reflectionStrength: { value: 0 }
  };
  function draw(renderer, scene, view, distance, strength) {
    uniforms.reflectionStrength.value = strength;
    if (!strength) return;
    const center = uniforms.contactPoint.value.copy(runner.position);
    center.y = roadHeight(distance) + .019;
    normal.set(0, 1, (roadHeight(distance + .1) - roadHeight(distance - .1)) / .2).normalize();
    mirror.position.copy(view.position).sub(center).reflect(normal).add(center);
    view.getWorldDirection(forward).reflect(normal);
    mirror.up.set(0, 1, 0).applyQuaternion(view.quaternion).reflect(normal);
    mirror.lookAt(forward.add(mirror.position));
    mirror.projectionMatrix.copy(view.projectionMatrix);
    mirror.updateMatrixWorld();
    uniforms.mirrorProjection.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    const previousTarget = renderer.getRenderTarget(), previousMaterial = scene.overrideMaterial;
    const shadows = renderer.shadowMap.autoUpdate;
    try {
      renderer.shadowMap.autoUpdate = false;
      scene.overrideMaterial = mask;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, mirror);
    } finally {
      renderer.setRenderTarget(previousTarget);
      scene.overrideMaterial = previousMaterial;
      renderer.shadowMap.autoUpdate = shadows;
    }
  }
  function apply(shader) {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 vDeckPoint;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\nvDeckPoint = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `
      varying vec3 vDeckPoint;
      uniform sampler2D reflectionMask;
      uniform mat4 mirrorProjection;
      uniform vec3 contactPoint;
      uniform float reflectionStrength;
    ` + shader.fragmentShader.replace('#include <colorspace_fragment>', `
      #include <colorspace_fragment>
      float rangeToRunner = distance(vDeckPoint, contactPoint);
      if (reflectionStrength > 0. && rangeToRunner < 7.) {
        vec4 projected = mirrorProjection * vec4(vDeckPoint, 1.);
        vec2 mirrorUv = projected.xy / projected.w * .5 + .5;
        vec2 border = min(mirrorUv, 1. - mirrorUv);
        float softness = .5 + min(2.7, rangeToRunner * .71);
        float shape = textureLod(reflectionMask, mirrorUv, softness).a;
        float fade = (1. - smoothstep(.1, 7., rangeToRunner)) * smoothstep(0., .045, min(border.x, border.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.24,.29,.39), reflectionStrength * fade * shape);
      }
    `);
  }
  return { draw, apply };
}
