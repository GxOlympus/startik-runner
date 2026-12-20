import * as THREE from 'three';
import { cloudField } from './cloud-field.js';

export function createAurora() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      cloudMap: { value: cloudField() },
      time: { value: 0 },
      aspect: { value: 1 },
      menuAmount: { value: 1 },
      viewBasis: { value: new THREE.Matrix3() },
      skyEye: { value: new THREE.Vector3() },
      lens: { value: new THREE.Vector2() }
    },
    vertexShader: `varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float time; uniform float aspect; uniform float menuAmount;
      uniform mat3 viewBasis; uniform vec3 skyEye; uniform vec2 lens;
      uniform sampler2D cloudMap;
      vec3 vapor(vec3 sky, vec3 field, float amount, float side) {
        float body = smoothstep(.085, .56, field.r);
        float sun = smoothstep(.13, .97, field.g);
        vec3 shade = mix(vec3(.79, .74, .906), vec3(.65, .81, .93), side);
        vec3 cloud = mix(shade, vec3(1., .995, 1.), sun);
        // Backlit, translucent wisps on the sunward side.
        cloud += vec3(.065,.047,.029) * (1. - body) * sun;
        return mix(sky, cloud, amount * (.76 * body + .24 * smoothstep(.01, .98, field.r)));
      }
      void main(){
        vec2 uv=vUv;
        float t=time*.055;
        vec3 ray = normalize(viewBasis * vec3((2.0 * uv - 1.0) * lens, -1.0));
        vec3 white=vec3(.985,.989,.992);
        vec3 col=white;
        vec2 drift=vec2(.06*sin(t),.055*cos(t*.8));
        float rose=exp(-dot((uv-vec2(-.08,.82)-drift)*vec2(2.8,1.65),
                            (uv-vec2(-.08,.82)-drift)*vec2(2.8,1.65)));
        float violet=exp(-dot((uv-vec2(.3,1.12)+drift)*vec2(2.4,3.),
                              (uv-vec2(.3,1.12)+drift)*vec2(2.4,3.)));
        float mint=exp(-dot((uv-vec2(1.1,.76)+drift)*vec2(2.8,1.8),
                            (uv-vec2(1.1,.76)+drift)*vec2(2.8,1.8)));
        float blue=exp(-dot((uv-vec2(.9,1.05)-drift)*vec2(2.5,3.),
                            (uv-vec2(.9,1.05)-drift)*vec2(2.5,3.)));
        col=mix(col,vec3(1.,.43,.69),rose*(.53 + .23*menuAmount));
        col=mix(col,vec3(.67,.49,1.),violet*(.38 + .20*menuAmount));
        col=mix(col,vec3(.32,.89,1.),blue*(.38 + .20*menuAmount));
        col=mix(col,vec3(.32,1.,.73),mint*(.48 + .22*menuAmount));
        float curtain=.77+.10*sin(uv.x*5.5+t)+.035*sin(uv.x*12.-t*.7);
        float band=(uv.y-curtain)/.12;
        float ribbon=exp(-band*band);
        vec3 sheen=mix(vec3(.86,.72,1.),vec3(.64,1.,.91),smoothstep(.2,.8,uv.x));
        col=mix(col,sheen,ribbon*(.19 + .13*menuAmount));
        // Preserve a broad, luminous white field around the playable road.
        float clearCenter=exp(-dot((uv-vec2(.5,.34))*vec2(2.7,2.1),
                                   (uv-vec2(.5,.34))*vec2(2.7,2.1)));
        col=mix(col,white,clearCenter*.86);
        vec2 sky = (uv - vec2(.79 + .035*sin(t), .78)) * vec2(1.9*clamp(aspect,.75,1.36),2.3);
        float blueHalo = exp(-dot(sky,sky)) * smoothstep(.37,.93,uv.y);
        col = mix(col,vec3(.58,.80,1.0),blueHalo*.28*menuAmount);
        float side = smoothstep(.13, .87, uv.x);
        vec3 mist = mix(vec3(.947,.876,.978), vec3(.775,.941,.991), side);
        float low = 1. - smoothstep(-.11,.13,ray.y);
        col = mix(col, mist, low * (.58 - .16 * menuAmount));
        // A distant layer wraps around the camera through the full intro orbit.
        // Integer repeats and a fixed mip keep the azimuth seam invisible.
        float angle = atan(ray.x, -ray.z) * .159154943;
        vec2 horizon = vec2(angle * 4., ray.y * 1.02) + vec2(.23 + time * .0026, .62);
        vec3 farCloud = textureLod(cloudMap, horizon, .35).rgb;
        float altitude = skyEye.y * .0025;
        float top = ray.y + altitude + .055 * (farCloud.b - .5);
        float veil = smoothstep(-.16,-.01,top) * (1. - smoothstep(.025,.185,top));
        float margin = .36 + .64 * smoothstep(.04,.43,abs(uv.x - .5));
        col = vapor(col, farCloud, veil * margin * .86, side);
        float heightHaze = exp(-abs(ray.y + .015) * 21.);
        col = mix(col, vec3(.99,.986,1.), heightHaze * .37);
        // Below the road a distant curved cloud bank replaces the receding
        // ground plane. Bounded parallax and explicit low-pass filtering avoid
        // aliasing and rapid optical flow when the camera looks down at speed.
        if (ray.y < -.025) {
          float down = -ray.y;
          vec2 driftNear = vec2(skyEye.x * .00024 + time * .0018, skyEye.z * .00031);
          vec2 driftFar = vec2(skyEye.x * .00011 - time * .0011, skyEye.z * .00012);
          vec2 softUv = vec2(3. * angle, .85 - down * .82 + altitude);
          vec3 under = textureLod(cloudMap, softUv + driftFar, 2.55).rgb;
          vec2 nearUv = vec2(2. * angle, .21 - down * .55 + altitude);
          vec3 billow = textureLod(cloudMap, nearUv + driftNear + .05 * (under.b - .5), 2.1).rgb;
          float blend = smoothstep(.025, .24, down);
          vec3 haze = mix(vec3(.94, .888, .99), vec3(.833, .951, 1.), side);
          float bounce = .55 + .45 * smoothstep(.08, .51, down);
          vec3 cushion = mix(haze, white, .15 + .23 * bounce);
          cushion = vapor(cushion, under, .42, side);
          billow.g = .26 + .71 * billow.g;
          cushion = vapor(cushion, billow, .78, side);
          col = mix(col, cushion, blend * (.96 - .25 * menuAmount));
        }
        float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
        gl_FragColor=vec4(clamp(col+grain/255.,0.,1.),1.);
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { scene, camera, update(time, view, distance, menuAmount) {
    view.updateMatrixWorld();
    const halfField = Math.tan(THREE.MathUtils.degToRad(view.fov) * .5);
    material.uniforms.time.value = time;
    material.uniforms.aspect.value = view.aspect;
    material.uniforms.menuAmount.value = menuAmount;
    material.uniforms.viewBasis.value.setFromMatrix4(view.matrixWorld);
    material.uniforms.skyEye.value.copy(view.position).z -= distance;
    material.uniforms.lens.value.set(view.aspect * halfField, halfField);
  } };
}
