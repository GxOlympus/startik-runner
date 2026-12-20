import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBiplane } from './biplane.js';

export function createBonusModels() {
  const pearl = new THREE.MeshStandardMaterial({ color: '#f3faf7', roughness: .28, metalness: .16 });
  const mint = new THREE.MeshPhysicalMaterial({ color: '#36ae93', roughness: .23, metalness: .3, clearcoat: .9 });
  const dark = new THREE.MeshStandardMaterial({ color: '#233e43', roughness: .35, metalness: .4 });
  const tire = new THREE.MeshStandardMaterial({ color: '#20272d', roughness: .85 });
  const light = new THREE.MeshBasicMaterial({ color: '#e4fff6', toneMapped: false });
  const tail = new THREE.MeshBasicMaterial({ color: '#ff547a', toneMapped: false });
  const chrome = new THREE.MeshStandardMaterial({ color: '#cbd9d9', roughness: .21, metalness: .75 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#364447', roughness: .66 });
  const gold = new THREE.MeshStandardMaterial({ color: '#f3c46a', roughness: .28, metalness: .6 });
  const blue = new THREE.MeshStandardMaterial({ color: '#79c6ee', roughness: .25, metalness: .3 });
  function add(group, geometry, material, x=0, y=0, z=0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x,y,z); mesh.castShadow = true; group.add(mesh); return mesh;
  }
  const box = (g,w,h,d,m,x,y,z,r=.08) => add(g,new RoundedBoxGeometry(w,h,d,3,r),m,x,y,z);
  const lacquer = new THREE.MeshPhysicalMaterial({
    color: '#5044e6', roughness: .21, metalness: .34, clearcoat: 1,
    clearcoatRoughness: .1, iridescence: .32, iridescenceIOR: 1.45,
    iridescenceThicknessRange: [200, 380]
  });
  const car = new THREE.Group();
  box(car,2.2,.24,3.82,dark,0,.49,0,.12);
  box(car,2.24,.46,3.68,lacquer,0,.73,0,.22);
  const hood = box(car,1.88,.31,1.48,lacquer,0,1,-1.17,.15);
  hood.rotation.x = -.12;
  box(car,.15,.022,1.3,pearl,0,1.16,-1.2,.01).rotation.x = -.12;
  box(car,1.95,.4,1.05,lacquer,0,.92,1.38,.19);
  box(car,1.48,.15,1.45,dark,0,.97,.07);
  box(car,1.22,.13,.64,rubber,0,1.04,.24);
  box(car,1.23,.51,.22,rubber,0,1.27,.62,.11).rotation.x = .16;
  box(car,1.28,.15,.11,pearl,0,1.5,.65,.055);
  box(car,1.5,.15,.29,dark,0,1.17,-.46,.07);
  box(car,1.33,.046,.04,light,0,1.24,-.27,.018);
  box(car,1.82,.16,.18,dark,0,.69,-1.98);
  box(car,1.84,.16,.18,dark,0,.64,1.99);
  box(car,1.54,.09,.085,tail,0,.84,1.98,.037);
  box(car,.51,.16,.04,pearl,0,.59,2.09,.03);
  box(car,.34,.026,.025,dark,0,.59,2.116,.01);
  for (const side of [-1,1]) {
    box(car,.14,.27,1.48,pearl,side*1.02,1.01,0,.07);
    box(car,.07,.13,.81,dark,side*1.14,.68,.18,.03);
    box(car,.06,.04,.76,light,side*1.17,.69,.18,.018);
    box(car,.47,.095,.10,light,side*.72,.91,-1.98,.045);
    box(car,.33,.12,.12,chrome,side*.88,.54,2.02,.05);
    box(car,.22,.12,.31,lacquer,side*1.02,1.3,-.42,.055);
    box(car,.16,.07,.022,chrome,side*1.04,1.3,-.25,.01);
    for (const z of [-1.22,1.22]) {
      box(car,.42,.35,1.05,lacquer,side*1.02,.9,z,.17);
      const wheel = new THREE.Group();
      wheel.name = 'drive-wheel'; wheel.position.set(side*1.1,.46,z);
      car.add(wheel);
      add(wheel,new THREE.CylinderGeometry(.44,.44,.33,28),tire).rotation.z = Math.PI/2;
      const rim = add(wheel,new THREE.TorusGeometry(.32,.038,8,28),chrome,side*.18);
      rim.rotation.y = Math.PI/2;
      add(wheel,new THREE.CylinderGeometry(.11,.11,.05,16),lacquer,side*.21).rotation.z = Math.PI/2;
      for (let i=0; i<5; i++) {
        const angle = i * Math.PI * 2 / 5;
        box(wheel,.039,.19,.052,chrome,side*.183,Math.cos(angle)*.2,Math.sin(angle)*.2,.02).rotation.x = angle;
      }
    }
  }
  const steer = add(car,new THREE.TorusGeometry(.25,.035,8,20),dark,0,1.34,-.45);
  steer.rotation.x = -.8;
  const shrink = new THREE.Group();
  const pill = new THREE.Group();
  pill.position.y = 1.6;
  shrink.add(pill);
  pill.rotation.z = -.6;
  for (const [side, material] of [[1,mint],[-1,pearl]]) {
    const half = new THREE.LatheGeometry([
      new THREE.Vector2(0,0), new THREE.Vector2(.35,0), new THREE.Vector2(.35,.28),
      ...Array.from({ length: 9 }, (_, i) => {
        const angle = (i+1) * Math.PI / 18;
        return new THREE.Vector2(.35*Math.cos(angle),.28+.35*Math.sin(angle));
      })
    ],32);
    add(pill,half,material).rotation.z = side === 1 ? 0 : Math.PI;
  }
  add(pill,new THREE.TorusGeometry(.349,.009,6,32),chrome).rotation.x = Math.PI/2;
  const magnet = new THREE.Group();
  const arc = add(magnet,new THREE.TorusGeometry(.44,.13,10,30,Math.PI),gold,0,1.6,0);
  arc.rotation.z = Math.PI;
  for (const x of [-.44,.44]) {
    box(magnet,.26,.5,.26,gold,x,1.85,0);
    box(magnet,.27,.19,.27,pearl,x,2.12,0);
  }
  const shield = new THREE.Group();
  const core = add(shield,new THREE.OctahedronGeometry(.62),blue,0,1.6,0);
  core.scale.z=.4;
  add(shield,new THREE.TorusGeometry(.78,.035,8,40),light,0,1.6,0);
  for (const [model, color] of [[shrink,mint],[magnet,gold],[shield,blue]]) {
    const ring=add(model,new THREE.TorusGeometry(.78,.025,8,40),color,0,.12,0);
    ring.rotation.x=Math.PI/2;
    model.userData.bonus=true;
  }
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(2.35,24,16),
    new THREE.MeshBasicMaterial({ color:'#80d8f5', transparent:true, opacity:.13, wireframe:true, depthWrite:false }));
  return { car, shrink, magnet, shield, bubble, plane: createBiplane() };
}
