import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trackPalette } from './road-light.js';
import { cleanName } from './leaderboard.mjs';

const TAU = Math.PI * 2;
const liveries = new WeakMap();

// The runway pickup, mounted aircraft and departing aircraft are clones.
// They share one name texture and clock, including across retries.
export function setPilotName(plane, value) {
  const livery = liveries.get(plane);
  const name = cleanName(value);
  if (name === livery.name) return;
  if (!livery.ink.map) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    livery.ink.map = map;
    livery.ink.needsUpdate = true;
  }
  const ctx = livery.ink.map.image.getContext('2d');
  ctx.clearRect(0, 0, 1024, 384);
  ctx.save();
  ctx.fillStyle = '#101c33';
  ctx.font = '900 316px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(512, 213);
  // Foreshortening from the chase view needs tall, condensed lettering.
  const width = ctx.measureText(name).width;
  ctx.transform(Math.min(1.16, 915 / Math.max(1, width)), 0, -.13, 1.15, 0, 0);
  ctx.fillText(name, 0, 0);
  ctx.restore();
  livery.ink.map.needsUpdate = true;
  livery.name = name;
}
export function updateWingLights(plane, time) {
  liveries.get(plane).clock.value = time % 16;
}

function edgeLight(clock, halo) {
  return new THREE.ShaderMaterial({
    uniforms: { time: clock },
    side: THREE.DoubleSide, toneMapped: false, transparent: halo,
    depthWrite: !halo, forceSinglePass: true,
    defines: halo ? { HALO: 1 } : {},
    vertexShader: `
      varying vec3 p;
      varying float across;
      void main() {
        p = position;
        across = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec3 p;
      varying float across;
      ${trackPalette}
      void main() {
        float phase = .082 * p.x + .034 * p.z + .07 * p.y - time * .125;
        vec3 tint = trackSpectrum(phase);
        float glint = pow(.5 + .5 * cos(6.2831853 * (phase * 2. + time * .0625)), 14.);
        #ifdef HALO
          float f = abs(2. * across - 1.);
          gl_FragColor = vec4(tint, (.53 + .16 * glint) * exp(-5.5 * f * f));
        #else
          gl_FragColor = vec4(mix(tint, vec3(1.), glint * .36), 1.);
        #endif
      }`
  });
}

// A parametric skin with shared normals along its span.
function surface(cols, rows, point) {
  const vertices = [], uv = [], faces = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols, v = j / rows;
    vertices.push(...point(u, v));
    uv.push(u, v);
    if (!i || !j) continue;
    const d = j * (cols + 1) + i, b = d - cols - 1;
    faces.push(b - 1, b, d, b - 1, d, d - 1);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

// Collapse fixed parts into a single draw per finish. Leave only the
// propeller joint animated. Mesh coordinates remain in aircraft space.
function batchParts(parent) {
  const groups = new Map();
  for (const obj of [...parent.children]) {
    if (!obj.isMesh) continue;
    obj.updateMatrix();
    let geo = obj.geometry;
    if (!geo.index) geo.setIndex(Array.from({length: geo.attributes.position.count}, (_, i) => i));
    geo.applyMatrix4(obj.matrix);
    if (!groups.has(obj.material)) groups.set(obj.material, []);
    groups.get(obj.material).push(geo);
    parent.remove(obj);
  }
  for (const [mat, pieces] of groups) {
    const obj = new THREE.Mesh(mergeGeometries(pieces), mat);
    obj.name = mat.name;
    obj.castShadow = obj.receiveShadow = !mat.transparent && !mat.isShaderMaterial;
    if (mat.transparent) obj.renderOrder = mat.name === 'wing-halo' ? 3 : 2;
    parent.add(obj);
    for (const g of pieces) g.dispose();
  }
}

export function createBiplane() {
  const plane = new THREE.Group();
  plane.name = 'Startik biplane';
  const white = new THREE.MeshPhysicalMaterial({
    name:'porcelain-white', color:0xfaffff, roughness:.29, metalness:.08, clearcoat:.72, clearcoatRoughness:.19,
    side:THREE.DoubleSide
  });
  const alloy = new THREE.MeshStandardMaterial({ color:0xa8b8ce, metalness:.86, roughness:.25 });
  const navy = new THREE.MeshStandardMaterial({ color:0x1d2a42, roughness:.33, metalness:.45, side:THREE.DoubleSide });
  const seam = new THREE.MeshStandardMaterial({ color:0x70869a, roughness:.45, metalness:.28 });
  const rubber = new THREE.MeshStandardMaterial({ color:0x121a24, roughness:.8 });
  const glass = new THREE.MeshPhysicalMaterial({ color:0x9dd9ff, transparent:true, opacity:.48, roughness:.12, side:THREE.DoubleSide, depthWrite:false });
  const ink = new THREE.MeshBasicMaterial({ name:'pilot-name', transparent:true, depthWrite:false, toneMapped:false, side:THREE.DoubleSide });
  const clock = { value: 0 };
  const glow = edgeLight(clock, true), led = edgeLight(clock, false);
  glow.name = 'wing-halo';
  led.name = 'wing-spectrum';
  liveries.set(plane, {clock, ink});
  function mesh(geometry, material, x=0, y=0, z=0, parent=plane) {
    const obj = new THREE.Mesh(geometry, material);
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function box(w,h,d,mat,x,y,z,parent) {
    return mesh(new RoundedBoxGeometry(w,h,d,2,Math.min(.09,w*.4,h*.4,d*.4)),mat,x,y,z,parent);
  }
  function rod(a,b,radius,mat=alloy) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const obj = mesh(new THREE.CylinderGeometry(radius,radius,start.distanceTo(end),10),mat);
    obj.position.copy(start).add(end).multiplyScalar(.5);
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),end.sub(start).normalize());
  }
  function tube(points,r,mat,closed=false) {
    const path = new THREE.CatmullRomCurve3(points.map(v => new THREE.Vector3(...v)),closed);
    mesh(new THREE.TubeGeometry(path,Math.max(12,points.length*2),r,8,closed),mat);
  }
  function ring(x,y,z,r,thickness,material) {
    return mesh(new THREE.TorusGeometry(r,thickness,10,48),material,x,y,z);
  }
  function hull(stations, mat) {
    mesh(surface(48,stations.length-1,(u,v) => {
      const [z,w,h,center] = stations[Math.round(v*(stations.length-1))];
      return [w*Math.cos(u*TAU),center+h*Math.sin(u*TAU),z];
    }),mat);
  }
  // Hand-faired engine cowling and rear fuselage. Recessed cockpit tub,
  // coaming, curved windscreen, panel and gauges remain open on top.
  hull([[-2.27,.47,.47,1.27],[-2.23,.54,.54,1.27],[-2.13,.57,.57,1.27],
    [-1.73,.57,.56,1.25],[-1.55,.55,.5,1.22],[-.84,.54,.43,1.17],[-.54,.53,.36,1.14]],white);
  hull([[.46,.53,.42,1.17],[.68,.52,.445,1.18],[.88,.489,.412,1.19],
    [1.51,.354,.31,1.24],[2.45,.147,.165,1.29],[2.78,.09,.085,1.3],[2.86,0,0,1.3]],white);
  mesh(surface(34,1,(u,v) => {
    const a = Math.PI*(.83 + 1.34*u);
    return [.55*Math.cos(a),1.21+.46*Math.sin(a),-.56+v*1.06];
  }),white);
  box(.98,.46,1.16,navy,0,1.17,-.02);
  box(.73,.39,.16,rubber,0,1.42,.38);
  const rim = ring(0,1.456,-.024,.507,.048,navy);
  rim.rotation.x = Math.PI/2;
  rim.scale.y = 1.18;
  const windscreen=mesh(new THREE.SphereGeometry(.52,32,16,0,Math.PI,0,Math.PI/2),glass,0,1.44,-.43);
  windscreen.scale.set(1,.84,.53);
  windscreen.rotation.y=Math.PI;
  tube(Array.from({length:17},(_,i)=>[.52*Math.cos(i*Math.PI/16),1.44+.438*Math.sin(i*Math.PI/16),-.432]),.021,alloy);
  box(.76,.19,.15,navy,0,1.43,-.48);
  for (const x of [-.2,0,.2]) {
    ring(x,1.43,-.395,.063,.011,alloy);
    box(.012,.068,.012,white,x,1.44,-.392).rotation.z = x*3.2;
  }
  // Semicircular tips, airfoil section and a gentle dihedral. Build the
  // printed name from the same surface so it follows the skin without flicker.
  function wing(y,z,span,chord,thick,top=false,tail=false) {
    const tip = tail ? .22 : .32;
    const profile = (x,f,upper=1) => {
      const a = Math.abs(x) / span;
      const cap = Math.max(0, (Math.abs(x)-span+tip)/tip);
      const taper = Math.sqrt(Math.max(0,1-cap*cap));
      const radius = chord * (1-.11*a*a) * taper;
      const sweep = (tail ? .11 : .085)*a*a;
      const lift = (tail ? .02 : .091)*a*a;
      const camber = .029*(1-f*f) + upper*thick*(1-.29*f)*Math.sqrt(Math.max(0,1-f*f));
      return [x,y+lift+camber*taper,z+sweep+radius*f];
    };
    const station = u => span * Math.sin((u-.5)*Math.PI);
    mesh(surface(72,32,(u,v) => profile(station(u),Math.cos(TAU*v),v < .5 ? 1 : -1)), white);
    const outline = [];
    for (const sign of [1,-1]) {
      for (let i=0;i<64;i++) {
        const x = sign * station(i/64);
        const point = profile(x,sign);
        point[1] += .012;
        outline.push(point);
      }
    }
    tube(outline, tail ? .025 : .044, led, true);
    // A pair of soft, transparent skirts wraps each wing without any
    // screen-wide bloom. One catches the edge view, one washes the paint.
    for (const vertical of [true,false]) {
      mesh(surface(outline.length, 2, (u,v) => {
        const i = Math.round(u*outline.length) % outline.length;
        const [x,h,d] = outline[i];
        const r = (v-.5)*(tail ? .24 : .46);
        if (vertical) return [x,h+r,d + .018*Math.sign(d-z)];
        const a = outline[(i+outline.length-1)%outline.length], b = outline[(i+1)%outline.length];
        const len = Math.hypot(b[0]-a[0],b[2]-a[2]);
        return [x-r*(b[2]-a[2])/len,h+.034,d+r*(b[0]-a[0])/len];
      }),glow);
    }
    for (const s of [-1,1]) {
      if (top) mesh(surface(20,18,(u,v) => {
        const x = s*2.02+(u-.5)*2.34;
        const p = profile(x,.72-1.39*v);
        p[1] += .008;
        return p;
      }),ink);
      const root = tail ? .17 : 1.12;
      const end = span-tip;
      const hinge = f => {
        const p = profile(s*f,.72);
        p[1] += .004;
        return p;
      };
      tube(Array.from({length:10},(_,i)=>hinge(root+(end-root)*i/9)),tail ? .006:.009,seam);
      for (const x of [root,end]) {
        tube([hinge(x),profile(s*x,.88),profile(s*x,.995)],.008,seam);
      }
      for (const t of [.13,.52,.86]) {
        const p = hinge(root+(end-root)*t);
        box(tail ? .074:.113,.022,.055,alloy,...p);
      }
      if (!tail) {
        for (let i=1;i<=7;i++) {
          const x = s*i*.421;
          for (const f of [-.85,.84]) {
            const p = profile(x,f);
            mesh(new THREE.SphereGeometry(.014,8,6),alloy,...p);
          }
          if (!top) tube(Array.from({length:12},(_,j)=>profile(x,-.94+j*.147)),.008,alloy);
        }
        tube([-.86,-.54,-.06,.43,.83].map(f=>profile(s*(span-tip-.045),f)),.035,navy);
      }
    }
  }
  wing(.966,-.09,3.46,.714,.084);
  wing(2.5,-1.05,3.72,.85,.101,true);
  wing(1.352,2.32,1.27,.45,.056,false,true);
  // Swept tail with a separate rudder hinge, bright spine and flush beacon.
  const fin = new THREE.Shape();
  fin.moveTo(1.64,1.36);
  fin.bezierCurveTo(2.1,1.62,2.11,2.21,2.49,2.21);
  fin.quadraticCurveTo(2.79,2.21,2.79,1.96);
  fin.lineTo(2.8,1.42);
  fin.quadraticCurveTo(2.8,1.34,2.72,1.33);
  fin.closePath();
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth:.079, bevelThickness:.027, bevelSize:.025, bevelSegments:4, curveSegments:18 });
  mesh(finGeo,white,.0395).rotation.y=-Math.PI/2;
  tube([[0,2.225,2.42],[0,2.21,2.69],[0,2.08,2.796],[0,1.92,2.81],[0,1.45,2.82]],.034,led);
  for (const s of [-1,1]) {
    rod([s*.068,1.43,2.58],[s*.068,2.17,2.575],.009,seam);
    // Cabane and interplane struts, ferrules, bracing wires and ties.
    for (const d of [-1,1]) {
      const a=[s*2.62,1.06,-.09+d*.439], b=[s*2.62,2.49,-1.05+d*.562];
      rod(a,b,.047,navy);
      for(const [x,h,z] of [a,b]) {
        mesh(new THREE.SphereGeometry(.082,12,8),alloy,x,h,z);
      }
      rod(a,[s*2.62,2.49,-1.05-d*.562],.01);
      rod([s*.49,1.3,-.71+d*.34],[s*.825,2.45,-1.08+d*.49],.034,navy);
      rod([s*.55,1.08,-.06+d*.36],b,.011);
      rod([s*.84,2.45,-1.08+d*.49],a,.011);
    }
    // Fuselage trim follows the taper down to the stabilizer.
    tube([[s*.52,1.14,.51],[s*.50,1.15,.81],[s*.376,1.19,1.43],[s*.193,1.25,2.28]],.032,navy);
    tube([[s*.52,1.22,.51],[s*.50,1.23,.81],[s*.375,1.27,1.43],[s*.193,1.33,2.28]],.019,led);
    for(let i=0;i<4;i++) {
      rod([s*.49,1.02,-1.47+i*.129],[s*.626,1.006,-1.44+i*.129],.047,navy);
      rod([s*.57,1.017,-1.46+i*.129],[s*.615,1.009,-1.449+i*.129],.055,alloy);
    }
    rod([s*.46,.91,-.88],[s*.937,.338,-.79],.064,navy);
    rod([s*.44,.87,.24],[s*.937,.338,-.79],.042,alloy);
    const wheel=ring(s*.971,.354,-.79,.248,.102,rubber);
    wheel.rotation.y = Math.PI/2;
    rod([s*.88,.354,-.79],[s*1.063,.354,-.79],.18,alloy);
    rod([s*1.064,.354,-.79],[s*1.084,.354,-.79],.128,navy);
    rod([s*1.085,.354,-.79],[s*1.1,.354,-.79],.074,white);
    for(let i=0;i<8;i++) {
      mesh(new THREE.SphereGeometry(.012,8,5),alloy,s*1.085,.354+.148*Math.cos(i*TAU/8),-.79+.148*Math.sin(i*TAU/8));
    }
  }
  rod([-.92,.354,-.79],[.92,.354,-.79],.037,alloy);
  rod([0,1.181,2.47],[0,.927,2.66],.03,navy);
  ring(0,.862,2.68,.103,.043,rubber).rotation.y=Math.PI/2;
  // Nine-cylinder radial engine and polished cowl retaining straps.
  for (const z of [-1.73,-2.11]) {
    ring(0,1.26,z,.567,.021,alloy);
    for(let j=0;j<24;j++) {
      mesh(new THREE.SphereGeometry(.015,8,5),navy,.569*Math.cos(TAU*j/24),1.26+.569*Math.sin(TAU*j/24),z);
    }
  }
  ring(0,1.27,-2.257,.467,.042,alloy);
  const bulkhead=mesh(new THREE.CylinderGeometry(.46,.46,.081,48),navy,0,1.27,-2.25);
  bulkhead.rotation.x=Math.PI/2;
  for (let i=0;i<9;i++) {
    const a=i*TAU/9;
    const at=r=>[Math.cos(a)*r,1.27+Math.sin(a)*r,-2.328];
    rod(at(.125),at(.4),.067,seam);
    for(const r of [.245,.282,.319,.356]) rod(at(r),at(r+.019),.079,alloy);
  }
  rod([0,1.27,-2.25],[0,1.27,-2.558],.119,alloy);
  const propeller = new THREE.Group();
  propeller.name='flight-propeller';
  propeller.position.set(0,1.27,-2.602);
  plane.add(propeller);
  for(const s of [-1,1]) {
    const blade=mesh(new THREE.SphereGeometry(1,18,16),navy,s*.041,s*.50,0,propeller);
    blade.scale.set(.099,.508,.044);
    blade.rotation.z=-.08;
    const marker=box(.123,.063,.072,white,s*.074,s*.908,0,propeller);
    marker.rotation.z=-.08;
  }
  const blur=new THREE.MeshBasicMaterial({ color:0xcad9ec, transparent:true, opacity:.078, side:THREE.DoubleSide, depthWrite:false });
  mesh(new THREE.CircleGeometry(1.014,64),blur,0,0,-.042,propeller);
  const spinner=mesh(new THREE.SphereGeometry(.171,32,20),white,0,1.27,-2.66);
  spinner.scale.z=1.62;
  batchParts(propeller);
  batchParts(plane);
  return plane;
}
