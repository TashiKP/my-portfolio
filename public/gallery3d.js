/* "My story" gallery, WebGL, photoreal pass.
   Layout and behaviour measured from the corridor on 100yearsmonet.com (see .reanimate/gallery/spec.md); everything here is
   our own: physically based materials from CC0 scans (assets/tex/CREDITS.txt), real spot lights with soft shadows in the
   picture lamps, a mirror pool, ambient occlusion, bloom and film grain. Pictures are Tashi's Photoshop pieces.
   GALLERY (index.html) owns the steps, the journey text and input; this file draws and moves the camera to GALLERY.cur. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const sec = document.getElementById('gallery');
const G = window.GALLERY;
const L = window.LOADER;
if (sec && G && !matchMedia('(prefers-reduced-motion: reduce)').matches) start(); else L && L.g3Done();

function start(){
  const cv = document.createElement('canvas'); cv.className = 'g-gl'; cv.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { L && L.g3Done(); return; }
  if (!renderer.capabilities.isWebGL2){ L && L.g3Done(); return; }
  sec.prepend(cv); sec.classList.add('webgl');

  // ---- measured layout (metres)
  const HW = 5.95, WALK_IN = 3.98, WALK_Y = .12, WATER_Y = .02, CEIL = 7.8, EYE = 1.65, FC = 2.65;
  const FOG = new THREE.Color(.0103, .0144, .0343);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;   // the hall never moves: draw the shadow maps once (and again after resizes)
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(FOG, .018); scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(50, 16/10, .05, 140);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // ---- textures (CC0 scans) and the image-based light that the gilt and brass reflect
  let loaded = false; THREE.DefaultLoadingManager.onLoad = () => { loaded = true; };
  THREE.DefaultLoadingManager.onProgress = (u, n, total) => L && L.set('tex', n/total);   // every texture in: the still for the Figma view can be taken
  const loader = new THREE.TextureLoader();
  const T = (src, rx, ry, srgb, rot) => { const t = loader.load(src); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    t.anisotropy = maxAniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rot){ t.center.set(.5, .5); t.rotation = rot; } return t; };
  const pm = new THREE.PMREMGenerator(renderer);
  new RGBELoader().load('assets/tex/studio_1k.hdr', h => { scene.environment = pm.fromEquirectangular(h).texture; h.dispose(); });
  scene.environmentIntensity = .12;

  // ---- frames, one per milestone, alternating walls; the last picture fills the arch
  const M = G.M, N = M.length, STEP = 8.5, Z0 = -14;
  const ASPECT = { 'ps-10':1, 'ps-1':1080/608, 'ps-9':1080/900, 'ps-6':1080/790, 'ps-13':1542/1600, 'ps-12':1600/1066, 'ps-7':1080/874 };
  const F = M.slice(0, N - 1).map((m, i) => {
    const a = ASPECT[m.img.match(/ps-\d+/)[0]] || 1.3, h = a > 1.25 ? 2.2 : 2.5, w = Math.min(3.7, h*a);
    return { i, side: i % 2 ? 1 : -1, z: Z0 - i*STEP, w, h };
  });
  const END = F[F.length - 1].z - 15, LEN = 4 - END, MID = (4 + END)/2;
  const stops = F.map(f => f.z + 12).concat([END + 15]);

  // ---- materials
  const plaster = (rx, ry, color) => new THREE.MeshStandardMaterial({ color, roughness: .95,
    map: T('assets/tex/plaster_col.jpg', rx, ry, true), normalMap: T('assets/tex/plaster_nrm.jpg', rx, ry), normalScale: new THREE.Vector2(.6, .6),
    roughnessMap: T('assets/tex/plaster_rgh.jpg', rx, ry) });
  const wallMat = plaster(LEN/3, CEIL/3, 0x23345f);
  const trimMat = plaster(1, 4, 0x1f2f56);
  const ceilMat = plaster(4, LEN/3, 0x0a0f1d);
  // boards run across the walkway (the scan's planks lie along u, which is across here); 1 tile ≈ 2 m
  const WR = [1, LEN/2];
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xa27654, roughness: 1,
    map: T('assets/tex/wood_col.jpg', ...WR, true), normalMap: T('assets/tex/wood_nrm.jpg', ...WR),
    roughnessMap: T('assets/tex/wood_rgh.jpg', ...WR), aoMap: T('assets/tex/wood_ao.jpg', ...WR) });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8c8680, roughness: .55,
    map: T('assets/tex/stone_col.jpg', LEN/2, .2, true), normalMap: T('assets/tex/stone_nrm.jpg', LEN/2, .2) });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xd0a65e, metalness: 1, roughness: .28, clearcoat: .3, clearcoatRoughness: .4, envMapIntensity: 14 });
  const liner = new THREE.MeshStandardMaterial({ color: 0x1a140c, roughness: .7 });
  const brass = new THREE.MeshPhysicalMaterial({ color: 0xc9a46a, metalness: 1, roughness: .22, envMapIntensity: 14 });

  const add = (geo, mat, x, y, z, ry = 0, rx = 0, shadow = [false, true]) => { const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.castShadow = shadow[0]; m.receiveShadow = shadow[1]; scene.add(m); return m; };

  // ---- the hall
  [-1, 1].forEach(s => {
    add(new THREE.PlaneGeometry(LEN, CEIL), wallMat, s*HW, CEIL/2, MID, -s*Math.PI/2);
    const top = add(new THREE.PlaneGeometry(HW - WALK_IN, LEN), woodMat, s*(HW + WALK_IN)/2, WALK_Y, MID, 0, -Math.PI/2);
    top.geometry.setAttribute('uv1', top.geometry.attributes.uv);
    add(new THREE.BoxGeometry(.32, .2, LEN), stoneMat, s*(WALK_IN + .1), WALK_Y - .07, MID, 0, 0, [false, true]);      // stone kerb
    add(new THREE.BoxGeometry(.09, .36, LEN), trimMat, s*(HW - .045), WALK_Y + .18, MID);                                 // skirting
    add(new THREE.BoxGeometry(.24, .22, LEN), trimMat, s*(HW - .12), CEIL - .3, MID);                                     // cornice
    add(new THREE.BoxGeometry(.05, .05, LEN), brass, s*(HW - .025), 4.7, MID);                                           // picture rail
    for (let z = 2; z > END + 1; z -= 3.4){                                                                               // pilasters
      if (F.some(f => f.side === s && Math.abs(f.z - z) < f.w/2 + .6)) continue;
      add(new RoundedBoxGeometry(.26, CEIL - .5, .52, 2, .03), trimMat, s*(HW - .13), (CEIL - .5)/2, z, 0, 0, [true, true]);
      add(new RoundedBoxGeometry(.34, .34, .66, 2, .03), trimMat, s*(HW - .17), WALK_Y + .17, z);
      add(new RoundedBoxGeometry(.34, .24, .66, 2, .03), trimMat, s*(HW - .17), CEIL - .62, z);
    }
  });
  add(new THREE.PlaneGeometry(2*HW, LEN), ceilMat, 0, CEIL, MID, 0, Math.PI/2);
  // basin floor under the water, so the edges read as a pool
  add(new THREE.PlaneGeometry(2*WALK_IN, LEN), new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 1 }), 0, -.35, MID, 0, -Math.PI/2);

  // back wall with an arched opening; the last picture is lit beyond it like daylight
  const AW = 5.0, AH = 6.9, r = AW/2, spring = WALK_Y + AH - r;
  const wallShape = new THREE.Shape(); wallShape.moveTo(-HW, 0); wallShape.lineTo(HW, 0); wallShape.lineTo(HW, CEIL); wallShape.lineTo(-HW, CEIL); wallShape.lineTo(-HW, 0);
  const hole = new THREE.Path(); hole.moveTo(-r, WALK_Y); hole.lineTo(r, WALK_Y); hole.lineTo(r, spring); hole.absarc(0, spring, r, 0, Math.PI, false); hole.lineTo(-r, WALK_Y);
  wallShape.holes.push(hole);
  const bw = new THREE.ShapeGeometry(wallShape, 48); const bwm = plaster(4, 3, 0x22325b);
  { const uv = bw.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)/3, uv.getY(i)/3); }
  add(bw, bwm, 0, 0, END);
  const tex = src => { const t = loader.load(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; };
  const A = M[N - 1];

  // ======== the end of the hall: a dressed-stone arch, a joined walnut double door with forged iron, and two torches ========
  // planar texture coordinates in metres (grain along u = the scan's plank direction) and a per-piece tint as vertex colour
  const dress = (geo, vertical, tint = 1, s = .45) => {
    const p = geo.attributes.position, n = p.count, uv = new Float32Array(n*2), col = new Float32Array(n*3);
    const ou = Math.random()*7, ov = Math.floor(Math.random()*5)*.2 + .05;
    for (let i = 0; i < n; i++){ const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (vertical){ uv[i*2] = (y + z*.3)*s + ou; uv[i*2 + 1] = x*s*.6 + ov; } else { uv[i*2] = (x + z*.3)*s + ou; uv[i*2 + 1] = y*s*.6 + ov; }
      col[i*3] = tint; col[i*3 + 1] = tint*(.97 + .03*tint); col[i*3 + 2] = tint*.95; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo; };
  const tint = () => .82 + Math.random()*.3;

  // -- stone: warm limestone, each block a slightly different shade, chamfered so the edges catch the torchlight
  const stoneDoor = new THREE.MeshStandardMaterial({ color: 0x8a7f72, roughness: .88, vertexColors: true,
    map: T('assets/tex/stone_col.jpg', 1, 1, true), normalMap: T('assets/tex/stone_nrm.jpg', 1, 1), normalScale: new THREE.Vector2(1.3, 1.3) });
  const block = (geo, x, y, z, rz = 0) => { const m = add(dress(geo, false, .75 + Math.random()*.35, .6), stoneDoor, x, y, z, 0, 0, [true, true]); m.rotation.z = rz; return m; };
  const SD = .44, SZ = END - .07;                                          // stone depth, back of the stonework
  const sector = (r0, r1, a0, a1) => { const sh = new THREE.Shape(); sh.absarc(0, 0, r1, a0, a1, false); sh.absarc(0, 0, r0, a1, a0, true); return sh; };
  const ext = (sh, d, bev = .018) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 10 });
  { const NV = 17, gap = .008;                                              // voussoirs, the middle one a projecting keystone
    for (let k = 0; k < NV; k++){ const a0 = Math.PI*k/NV + gap/r, a1 = Math.PI*(k + 1)/NV - gap/r, key = k === (NV - 1)/2;
      block(ext(sector(r + .01, r + (key ? .78 : .58), a0, a1), SD + (key ? .08 : 0)), 0, spring, SZ); }
    [-1, 1].forEach(sd => {
      let y = WALK_Y, i = 0;                                                // jambs: stacked blocks, long and short in turn
      while (y < spring - .05){ const h = Math.min(.52, spring - y), w = i % 2 ? .52 : .74;
        block(new RoundedBoxGeometry(w, h - .012, SD, 2, .02), sd*(r + .01 + w/2), y + h/2, SZ + SD/2); y += h; i++; }
      block(new RoundedBoxGeometry(.92, .2, SD + .12, 2, .025), sd*(r + .4), spring - .1, SZ + (SD + .12)/2);   // capital where the arch springs
      block(new RoundedBoxGeometry(.96, .28, SD + .16, 2, .03), sd*(r + .42), WALK_Y + .14, SZ + (SD + .16)/2); // plinth
    });
    block(new RoundedBoxGeometry(AW + .9, .24, .8, 2, .03), 0, WALK_Y - .1, END + .35);                    // threshold, standing in the water
  }

  // -- the door: two leaves of walnut joinery set at the back of the stone reveal
  const DG = .002, DZ = END - .06, doorSp = spring - WALK_Y, R1 = r - .3;   // half seam, front face, springing height, head-rail inner radius
  const doorWood = new THREE.MeshPhysicalMaterial({ color: 0x6b4630, roughness: .58, clearcoat: .18, clearcoatRoughness: .5, envMapIntensity: .5, vertexColors: true,
    map: T('assets/tex/wood_col.jpg', 1, 1, true), normalMap: T('assets/tex/wood_nrm.jpg', 1, 1), normalScale: new THREE.Vector2(.7, .7),
    roughnessMap: T('assets/tex/wood_rgh.jpg', 1, 1) });
  const iron = new THREE.MeshStandardMaterial({ color: 0x1d1b19, metalness: .8, roughness: .48, envMapIntensity: 1.4,
    normalMap: T('assets/tex/stone_nrm.jpg', 3, 3), normalScale: new THREE.Vector2(.35, .35) });
  const piece = (geo, vertical, x, y, z) => add(dress(geo, vertical, tint()), doorWood, x, y, z, 0, 0, [true, true]);
  const studs = [];
  [-1, 1].forEach(sd => {
    const xo = sd*r, xm = sd*DG, Y = v => WALK_Y + v;
    // backing boards: the arched leaf, darker, seen in the panel recesses
    const R2 = r + .06, sh = new THREE.Shape(), a0 = Math.acos(DG/R2);
    sh.moveTo(sd*R2, 0); sh.lineTo(xm, 0); sh.lineTo(xm, doorSp + Math.sqrt(R2*R2 - DG*DG));
    if (sd < 0) sh.absarc(0, doorSp, R2, Math.PI - a0, Math.PI, false); else sh.absarc(0, doorSp, R2, a0, 0, true);
    sh.lineTo(sd*R2, 0);
    const back = new THREE.Mesh(dress(new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: false, curveSegments: 48 }), true, .55), doorWood);
    back.position.set(0, WALK_Y, DZ - .14); back.castShadow = back.receiveShadow = true; scene.add(back);
    // frame: outer stile, meeting stile, four rails, and a curved head rail; grain runs along each piece
    const FZ = DZ - .03, FD = .07, SW = .28, MW = .24, span = r - DG - SW - MW, cx = sd*(DG + MW + span/2);
    piece(new RoundedBoxGeometry(SW, 4.6, FD, 2, .012), true, sd*(r - SW/2), Y(2.3), FZ);
    const mTop = doorSp + Math.sqrt(R1*R1 - (DG + MW/2)**2);
    piece(new RoundedBoxGeometry(MW, mTop, FD, 2, .012), true, sd*(DG + MW/2), Y(mTop/2), FZ);
    [[0, .36], [1.55, 1.85], [3.55, 3.8], [4.25, 4.5]].forEach(([y0, y1]) => piece(new RoundedBoxGeometry(span, y1 - y0, FD, 2, .012), false, cx, Y((y0 + y1)/2), FZ));
    const hr = new THREE.Mesh(dress(ext(sd < 0 ? sector(R1, R2, Math.PI/2 + .001, Math.PI) : sector(R1, R2, 0, Math.PI/2 - .001), FD - .02, .01), false, tint()), doorWood);
    hr.position.set(0, spring, FZ - FD/2 + .01); hr.castShadow = hr.receiveShadow = true; scene.add(hr);
    // raised panels: a bevelled field in each opening, with a small moulding round the edge
    const raised = (shape, vertical) => dress(new THREE.ExtrudeGeometry(shape, { depth: .012, bevelEnabled: true, bevelThickness: .028, bevelSize: .07, bevelSegments: 1, curveSegments: 40 }), vertical, tint());
    [[.36, 1.55], [1.85, 3.55], [3.8, 4.25]].forEach(([y0, y1]) => {
      const w = span - .16, h = (y1 - y0) - .16, rs = new THREE.Shape(); rs.moveTo(-w/2, -h/2); rs.lineTo(w/2, -h/2); rs.lineTo(w/2, h/2); rs.lineTo(-w/2, h/2); rs.lineTo(-w/2, -h/2);
      const m = new THREE.Mesh(raised(rs, true), doorWood); m.position.set(cx, Y((y0 + y1)/2), DZ - .085); m.castShadow = m.receiveShadow = true; scene.add(m);
      [[span, .025, 0, (y1 - y0)/2 - .0125], [span, .025, 0, -(y1 - y0)/2 + .0125], [.025, y1 - y0, span/2 - .0125, 0], [.025, y1 - y0, -span/2 + .0125, 0]].forEach(([bw, bh, dx, dy]) =>
        piece(new RoundedBoxGeometry(bw, bh, .03, 2, .01), bw < bh, cx + dx, Y((y0 + y1)/2 + dy), DZ - .055));
    });
    { // the arched top panel between the top rail and the head rail
      const xi = DG + MW + .08, yb = 4.5 + .08 - doorSp, rr = R1 - .08, ang = v => Math.acos(v/rr);
      const ts = new THREE.Shape(); ts.moveTo(sd*xi, yb); ts.lineTo(sd*Math.sqrt(rr*rr - yb*yb), yb);
      if (sd < 0) ts.absarc(0, 0, rr, Math.PI - Math.asin(yb/rr), Math.PI - ang(xi), true); else ts.absarc(0, 0, rr, Math.asin(yb/rr), ang(xi), false);
      ts.lineTo(sd*xi, yb);
      const m = new THREE.Mesh(raised(ts, true), doorWood); m.position.set(0, spring, DZ - .085); m.castShadow = m.receiveShadow = true; scene.add(m);
    }
    // forged iron: three strap hinges with spade ends and nail heads, a ring pull, a keyhole plate
    [.55, 2.55, 4.05].forEach(yy => {
      const L = 1.55, x0 = xo - sd*.02, xc = x0 - sd*L/2;
      add(new RoundedBoxGeometry(L, .075, .016, 2, .006), iron, xc, Y(yy), DZ + .012, 0, 0, [true, true]);
      const tip = add(new RoundedBoxGeometry(.13, .13, .016, 2, .006), iron, x0 - sd*L, Y(yy), DZ + .012, 0, 0, [true, true]); tip.rotation.z = Math.PI/4;
      for (let k = 0; k < 6; k++) studs.push([x0 - sd*(.12 + k*.26), Y(yy), DZ + .02]);
    });
    [[.18], [1.7], [3.67], [4.37]].forEach(([yy]) => { for (let k = 0; k < 4; k++) studs.push([cx + (k - 1.5)*span/4, Y(yy), DZ + .006]); });
    const hx = sd*(DG + .14), hy = Y(1.45);
    add(new THREE.CylinderGeometry(.085, .085, .014, 40), iron, hx, hy + .12, DZ + .012, 0, Math.PI/2, [true, true]);
    add(new THREE.CylinderGeometry(.02, .02, .05, 12), iron, hx, hy + .12, DZ + .035, 0, Math.PI/2, [true, false]);
    const ring = add(new THREE.TorusGeometry(.12, .016, 16, 48), iron, hx, hy, DZ + .05, 0, 0, [true, true]); ring.rotation.x = -.22;
    if (sd > 0){ add(new RoundedBoxGeometry(.07, .2, .012, 2, .006), iron, hx, hy - .34, DZ + .01, 0, 0, [true, true]);
      add(new RoundedBoxGeometry(.012, .04, .02, 1, .002), new THREE.MeshBasicMaterial({ color: 0x0b0704 }), hx, hy - .34, DZ + .017); }
  });
  { const g = new THREE.SphereGeometry(.022, 12, 6, 0, Math.PI*2, 0, Math.PI/2); g.rotateX(Math.PI/2);
    const im = new THREE.InstancedMesh(g, iron, studs.length), o = new THREE.Object3D();
    studs.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; scene.add(im); }

  // -- light from beyond, painted on (no sub-pixel gaps to shimmer): a soft glow at the foot of the door and on the water
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,190,120,1)'); g.addColorStop(.35, 'rgba(255,150,70,.35)'); g.addColorStop(1, 'rgba(255,120,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glowMat = o => new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd2a0 });
  // a warm downlight from the ceiling picks out the joinery and the iron
  const doorLight = new THREE.SpotLight(0xffe2c2, 55, 0, .5, .9, 2); doorLight.position.set(0, CEIL - .4, END + 3.6); doorLight.target.position.set(0, 2.4, END);
  doorLight.castShadow = true; doorLight.shadow.mapSize.set(1024, 1024); doorLight.shadow.bias = -.0008; doorLight.shadow.normalBias = .02; doorLight.shadow.camera.near = .5; doorLight.shadow.camera.far = 14;
  scene.add(doorLight, doorLight.target);

  // -- torches: forged sconce, tapered wooden torch with a charred glowing head, a layered flame, embers, and a steady light that casts shadows
  const FN = /* glsl */`
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + 1.), f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a*n(p); p = p*2.07 + 3.1; a *= .5; } return s; }`;
  const flameMat = seed => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uSeed: { value: seed } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`,
    fragmentShader: /* glsl */`uniform float uTime; uniform float uSeed; varying vec2 vUv;` + FN + /* glsl */`
      void main(){
        float t = uTime + uSeed*17., y = vUv.y; vec2 p = vec2(vUv.x*2. - 1., y);
        float turb = fbm(vec2(p.x*2.2, y*2.4 - t*1.9));
        p.x += (turb - .5)*.55*y*y + sin(t*1.7 + y*3.)*.04*y;                 // sway grows towards the tip
        float w = .62*pow(max(1. - y, 0.), .6)*smoothstep(0., .2, y + .04);      // teardrop: round at the base, a point at the top
        float body = smoothstep(w, w*.35, abs(p.x));
        float tongues = fbm(vec2(p.x*5., y*3.4 - t*2.8));
        body *= smoothstep(.2, .55, tongues + (1. - y)*.75);                   // licks break off near the top
        float core = smoothstep(.2, .0, length(vec2(p.x*1.6, (y - .22)*1.6)))*.85;
        vec3 col = mix(vec3(.9, .18, .03), vec3(1., .62, .2), smoothstep(.1, .8, body*(1. - y*.6)));
        col = mix(col, vec3(1., .93, .78), core);
        col += vec3(.15, .3, 1.)*smoothstep(.12, .0, y)*smoothstep(.35, .05, abs(p.x))*.7;   // blue at the root
        float a = body*(1.3 - y*.5) + core*.8;
        gl_FragColor = vec4(col*a, 1.);
      }` });
  const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,170,90,.9)'); g.addColorStop(.3, 'rgba(255,120,50,.25)'); g.addColorStop(1, 'rgba(255,90,30,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const emberU = { uTime: { value: 0 }, uPx: { value: 1 } };
  const torchWood = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: .8, map: T('assets/tex/wood_col.jpg', .3, 1, true, Math.PI/2), normalMap: T('assets/tex/wood_nrm.jpg', .3, 1, false, Math.PI/2) });
  const charMat = new THREE.MeshStandardMaterial({ color: 0x0e0907, roughness: .95, emissive: 0xff5a14, emissiveIntensity: .12,
    emissiveMap: T('assets/tex/stone_nrm.jpg', 1, 1), normalMap: T('assets/tex/stone_nrm.jpg', 1, 1), normalScale: new THREE.Vector2(1.5, 1.5) });
  const flames = [];
  [-1, 1].forEach(sd => {
    const x = sd*(r + 1.25), y = WALK_Y + 3.05, z = END + .02;
    add(new RoundedBoxGeometry(.17, .46, .035, 2, .01), iron, x, y - .5, z + .018, 0, 0, [true, true]);               // wall plate
    [[-.05, -.33], [.05, -.33], [-.05, -.67], [.05, -.67]].forEach(([dx, dy]) => studs.length && add(new THREE.SphereGeometry(.014, 10, 6, 0, Math.PI*2, 0, Math.PI/2), iron, x + dx, y + dy, z + .036, 0, Math.PI/2));
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, y - .6, z + .03), new THREE.Vector3(x, y - .62, z + .2), new THREE.Vector3(x, y - .45, z + .33), new THREE.Vector3(x, y - .3, z + .36)]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .017, 10), iron); arm.castShadow = true; scene.add(arm);
    const tz = z + .37, tilt = .2;                                                                                     // torch leans out from the wall
    [-.28, -.02].forEach(dy => { const ring = add(new THREE.TorusGeometry(.05, .011, 8, 24), iron, x, y + dy, tz + dy*Math.sin(tilt)*-.9, 0, Math.PI/2 - tilt, [true, true]); });
    const handle = add(new THREE.CylinderGeometry(.034, .024, .7, 16), torchWood, x, y - .2, tz + .05, 0, 0, [true, true]); handle.rotation.x = tilt;
    const head = add(new THREE.CylinderGeometry(.058, .046, .2, 16), charMat, x, y + .2, tz - .03, 0, 0, [true, false]); head.rotation.x = tilt;
    const fy = y + .32, fz = tz - .055;
    [[.78, 1.05, 0], [.46, .62, 1.7]].forEach(([w, h, seed]) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flameMat(sd + seed)); f.position.set(x, fy + h*.42, fz); scene.add(f); flames.push(f); });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(x, fy + .3, fz); scene.add(halo); flames.push(halo);
    // embers drifting up out of the flame
    const EN = 26, ep = new Float32Array(EN*3), es = new Float32Array(EN); for (let i = 0; i < EN; i++){ ep.set([x, fy + .1, fz], i*3); es[i] = Math.random(); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('seed', new THREE.BufferAttribute(es, 1));
    scene.add(new THREE.Points(eg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: emberU,
      vertexShader: /* glsl */`attribute float seed; uniform float uTime; uniform float uPx; varying float vA;
        void main(){ float life = fract(uTime*(.18 + seed*.22) + seed*7.3); vec3 p = position;
          p.y += life*1.6; p.x += sin(life*6. + seed*40.)*.12*life; p.z += cos(life*5. + seed*20.)*.08*life;
          vec4 mv = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*mv;
          gl_PointSize = max(1., (1. + 1.5*seed)*3.5*uPx/-mv.z*4.); vA = (1. - life)*smoothstep(0., .08, life)*step(.35, seed); }`,
      fragmentShader: /* glsl */`varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .55, .18)*smoothstep(.5, 0., d)*vA*1.6, 1.); }` })));
    const L = new THREE.PointLight(0xff9a4d, 16, 22, 1.6); L.position.set(x, fy + .35, fz + .25);
    L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.bias = -.003; L.shadow.normalBias = .03; L.shadow.camera.near = .15; L.shadow.camera.far = 22; scene.add(L);
  });

  // ---- frames: picture, liner, rounded gilt moulding, brass picture light with a real spot light
  const label = (m) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.font = '400 34px Inter, system-ui, sans-serif'; x.fillText(String(m.y), 6, 48);
    x.font = '300 64px Inter, system-ui, sans-serif';
    let line = '', y = 130; for (const w of m.title.split(' ')){ if (x.measureText(line + w).width > 1000){ x.fillText(line, 4, y); line = ''; y += 74; } line += w + ' '; } x.fillText(line, 4, y);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; };
  const labs = [], spots = [], bulbs = [], pmats = [];
  F.forEach((f, k) => {
    const grp = new THREE.Group(); grp.position.set(f.side*HW, FC, f.z); grp.rotation.y = -f.side*Math.PI/2; scene.add(grp);
    const ptex = tex(M[k].img); const pmat = new THREE.MeshStandardMaterial({ map: ptex, emissiveMap: ptex, emissive: 0xffffff, emissiveIntensity: 0, roughness: .62, metalness: 0, envMapIntensity: .3 }); pmats.push(pmat);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), pmat); p.position.z = .085; p.receiveShadow = true; grp.add(p);
    const ln = new THREE.Mesh(new THREE.BoxGeometry(f.w + .08, f.h + .08, .06), liner); ln.position.z = .04; ln.receiveShadow = true; grp.add(ln);
    const b = .13, bar = (w, h, x, y) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, .14, 3, .045), gold); m.position.set(x, y, .08); m.castShadow = true; m.receiveShadow = true; grp.add(m); };
    bar(f.w + .08 + 2*b, b, 0, f.h/2 + .04 + b/2); bar(f.w + .08 + 2*b, b, 0, -f.h/2 - .04 - b/2); bar(b, f.h + .08, -f.w/2 - .04 - b/2, 0); bar(b, f.h + .08, f.w/2 + .04 + b/2, 0);
    // picture lamp: brass hood on an arm
    const lw = Math.min(1.5, f.w*.5);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, lw, 20, 1, false, 0, Math.PI*1.3), brass); hood.rotation.z = Math.PI/2; hood.rotation.x = -.6; hood.position.set(0, f.h/2 + .42, .42); hood.castShadow = true; grp.add(hood);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .5, 10), brass); arm.rotation.x = Math.PI/2.7; arm.position.set(0, f.h/2 + .3, .21); arm.castShadow = true; grp.add(arm);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(lw*.92, .012, .03), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.6), fog: false })); bulb.position.set(0, f.h/2 + .37, .44); grp.add(bulb); bulbs.push(bulb.material);
    const sp = new THREE.SpotLight(0xffe8d2, 0, 0, 1.15, 1, 2);
    sp.castShadow = true; sp.shadow.mapSize.set(512, 512); sp.shadow.bias = -.0012; sp.shadow.normalBias = .02; sp.shadow.radius = 6; sp.shadow.camera.near = .1; sp.shadow.camera.far = 9;
    grp.add(sp); sp.position.set(0, f.h/2 + .45, .75); sp.target.position.set(0, -FC + WALK_Y, .9); grp.add(sp.target); spots.push(sp);
    const lm = new THREE.MeshBasicMaterial({ map: label(M[k]), transparent: true, opacity: .2, depthWrite: false, color: 0xc8c8cc });
    const l = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .85), lm); l.position.set((f.side < 0 ? 1 : -1)*(f.w/2 + .35 + 1.7), f.h/2 - .3, .03); grp.add(l); labs.push(lm);
  });
  const archLab = new THREE.MeshBasicMaterial({ map: label(A), transparent: true, opacity: .2, depthWrite: false, color: 0xc8c8cc });

  // dim fill: deep blue sky light from above, nearly nothing from the black water
  scene.add(new THREE.HemisphereLight(0x2a3d78, 0x1a0e06, 4.4));

  // ---- the pool: a mirror broken by two scrolling wave maps and pointer ripples; murky where you look straight down
  const RIP = 12, rip = Array.from({ length: RIP }, () => new THREE.Vector4(0, 0, -99, 0));
  const wn = T('assets/tex/waternormals.jpg', 1, 1);
  const water = new Reflector(new THREE.PlaneGeometry(2*WALK_IN - .1, LEN), {
    textureWidth: 1, textureHeight: 1, clipBias: .003, multisample: 0, color: new THREE.Color(1, 1, 1),
    shader: {
      name: 'GalleryPool',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tNormal: { value: wn }, uTime: { value: 0 }, uFog: { value: FOG }, uRip: { value: rip } },
      vertexShader: /* glsl */`uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix*vec4(position, 1.); vW = (modelMatrix*vec4(position, 1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`,
      fragmentShader: /* glsl */`uniform vec3 color; uniform sampler2D tDiffuse; uniform sampler2D tNormal; uniform float uTime; uniform vec3 uFog; uniform vec4 uRip[${RIP}];
        varying vec4 vUv; varying vec3 vW;
        vec3 nrm(vec2 p){ return texture2D(tNormal, p).rgb*2. - 1.; }
        void main(){
          vec2 w = vW.xz; float t = uTime;
          vec3 n = nrm(w*.09 + vec2(t*.006, t*.004)) + nrm(w*.21 - vec2(t*.005, -t*.007)) + .6*nrm(w*.55 + vec2(-t*.011, t*.009));
          float camD = length(cameraPosition.xz - w); n.xy *= mix(1., .4, smoothstep(4., 30., camD));
          vec2 nr = vec2(0.); float crest = 0.;
          for (int i = 0; i < ${RIP}; i++){ vec2 d = w - uRip[i].xy; float age = t - uRip[i].z; float rr = length(d);
            float env = exp(-pow((rr - age*1.6)*.9, 2.))*exp(-age*.55)*step(0., age)*uRip[i].w; float wv = sin(rr*8. - age*10.)*env;
            nr += normalize(d + .001)*wv; crest += max(wv, 0.)*env; }
          // a slow swell plus fine chop near you; reflections are pulled into vertical streaks the way still water smears light
          vec3 fine = nrm(w*1.3 + vec2(t*.02, -t*.015)) + nrm(w*2.7 - vec2(-t*.03, t*.025));
          n.xy += fine.xy*.35*exp(-camD*.08);
          vec4 q = vUv; q.xy += (n.xy*vec2(.03, .09) + nr*.05)*q.w;
          vec3 refl = vec3(0.); for (int k = 0; k < 5; k++){ float a = float(k)*2.39996, r = sqrt((float(k) + .5)/5.); refl += texture2D(tDiffuse, q.xy/q.w + vec2(cos(a)*.0012, sin(a)*.012)*r).rgb; } refl /= 5.;
          refl *= 1.35;
          vec3 toEye = cameraPosition - vec3(w.x, 0., w.y); float fres = .03 + .97*pow(1. - clamp(abs(toEye.y)/length(toEye), 0., 1.), 5.);
          vec3 body = vec3(.006, .008, .012) + vec3(.01, .014, .03)*smoothstep(.2, .8, nrm(w*.05 + t*.003).x*.5 + .5);   // murky depth variation
          float kerb = smoothstep(${(WALK_IN - .35).toFixed(2)}, ${WALK_IN.toFixed(2)}, abs(w.x));
          vec3 col = mix(body, refl, clamp(.35 + fres, 0., 1.));
          vec3 nn = normalize(vec3(n.x, n.y, max(n.z, .3))); float g = pow(max(1. - length(nn.xy), 0.), 60.); col += vec3(1., .8, .55)*g*.04*exp(-camD*.05);   // glints
          col += vec3(.9, .85, .75)*crest*.25;
          col *= 1. - kerb*.45;                                                   // shadow under the kerb
          col += vec3(.6, .55, .5)*pow(kerb, 8.)*.03*exp(-camD*.04);              // thin wet line where water meets stone
          col = mix(col, uFog, 1. - exp(-pow(length(toEye)*.018, 2.)));
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  water.rotation.x = -Math.PI/2; water.position.set(0, WATER_Y, MID); scene.add(water);
  const wU = water.material.uniforms;

  // ---- dust in the lamp light
  const DN = 260, dp = new Float32Array(DN*3), ds = new Float32Array(DN);
  for (let i = 0; i < DN; i++){ dp.set([(Math.random()*2 - 1)*HW*.9, .3 + Math.random()*5.5, 4 + Math.random()*(END - 4)], i*3); ds[i] = Math.random(); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(ds, 1));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */`attribute float seed; uniform float uTime; uniform float uPx; varying float vA;
      void main(){ vec3 p = position; float t = uTime*.05 + seed*6.28; p += vec3(sin(t*1.3)*.25, sin(t*.9 + seed*3.)*.35, cos(t*1.1)*.25);
        vec4 mv = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*mv; gl_PointSize = max(1., (1. + 1.6*seed)*6.*uPx/-mv.z);
        vA = (.4 + .6*(sin(uTime*.6 + seed*20.)*.5 + .5))*smoothstep(26., 2., -mv.z); }`,
    fragmentShader: /* glsl */`varying float vA; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .9, .79), smoothstep(.5, 0., r)*vA*.5); }` }));
  scene.add(dust);

  // ---- post: ambient occlusion, a soft bloom on the lamps and the arch, then grain, vignette and a touch of lens fringing
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .45, .6, .92);   // only true highlights glow, not the photos composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`,
    fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
      void main(){ vec2 c = vUv - .5; float d = dot(c, c);
        vec3 col; col.r = texture2D(tDiffuse, vUv - c*d*.012).r; col.g = texture2D(tDiffuse, vUv).g; col.b = texture2D(tDiffuse, vUv + c*d*.012).b;
        vec2 e = abs(c)*2.; float corner = pow(pow(e.x, 4.) + pow(e.y, 4.), .25);    // rounded-square distance, reaches the corners
        col *= mix(1., .38, smoothstep(.35, .95, length(c)*1.6));
        col *= mix(1., .08, smoothstep(.75, 1.25, corner));
        col *= mix(.12, 1., smoothstep(1., .62, vUv.y));          // top of the frame falls away into black
        col *= mix(.6, 1., smoothstep(0., .12, vUv.y));
        col += (h(vUv*uRes + fract(uTime)*311.) - .5)*.035;
        gl_FragColor = vec4(col, 1.); }` });
  composer.addPass(finish);
  window.__G3 = { bloom, finish, composer, renderer, scene, get water(){ return water; } };   // for checks

  // ---- camera and pointer
  const cam = { z: stops[0] + 10, look: [0, 0], lookT: [0, 0], yaw: 0 };
  camera.position.set(0, EYE, cam.z);
  const clock = new THREE.Clock();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y), hit = new THREE.Vector3();
  let ripK = 0, lastRip = 0, lastHit = null;
  addEventListener('pointermove', e => {
    cam.lookT = [e.clientX/innerWidth - .5, e.clientY/innerHeight - .5];
    const rc = cv.getBoundingClientRect(); if (!rc.width) return;
    ndc.set(((e.clientX - rc.left)/rc.width)*2 - 1, -((e.clientY - rc.top)/rc.height)*2 + 1); ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(waterPlane, hit) || Math.abs(hit.x) > WALK_IN) return;
    const now = clock.elapsedTime; if (now - lastRip < .12 || (lastHit && lastHit.distanceTo(hit) < .35)) return;
    lastRip = now; lastHit = hit.clone(); rip[ripK++ % RIP].set(hit.x, hit.z, now, .7);
  }, { passive: true });
  G.onEnter = () => { cam.z = stops[0] + 10; };

  const txt = sec.querySelector('.g-txt');
  const maxQ = Math.min(devicePixelRatio || 1, 1.5), minQ = Math.min(maxQ, (devicePixelRatio || 1) > 1 ? 1 : .75); let quality = maxQ;
  let walkFrom = cam.z, walkTo = stops[0], lastCur = -1, size = [0, 0], arrivedAt = 0, burnt = false;
  const story = sec.querySelector('.g-story');
  const lit = F.map(() => 0);

  function resize(){
    const w = sec.clientWidth, h = sec.clientHeight; if (!w || !h) return; size = [w, h];
    const dpr = quality;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr); composer.setSize(w, h); bloom.setSize(w*dpr*.5, h*dpr*.5);
    camera.aspect = w/h; camera.fov = w/h < 1.2 ? 62 : 50; camera.updateProjectionMatrix();
    water.getRenderTarget().setSize(Math.round(w*dpr*.5), Math.round(h*dpr*.5));
    finish.uniforms.uRes.value.set(w*dpr, h*dpr); dust.material.uniforms.uPx.value = h*dpr/900; emberU.uPx.value = h*dpr/900;
  }
  // frame-time governor: if frames run slow, draw fewer pixels; if there's headroom, step back up
  let ft = [], lastNow = performance.now();
  function govern(){
    const now = performance.now(), d = now - lastNow; lastNow = now; if (d > 200) { ft = []; return; }   // tab was hidden or paused
    ft.push(d); if (ft.length < 40) return;
    const avg = ft.reduce((a, b) => a + b, 0)/ft.length; ft = [];
    const next = avg > 22 ? quality - .25 : avg < 14 && quality < maxQ ? quality + .25 : quality;
    const q = Math.max(minQ, Math.min(maxQ, next)); if (q !== quality){ quality = q; resize(); shadowFrames = 1; }
  }
  resize(); addEventListener('resize', () => { resize(); shadowFrames = 2; });

  let shown = false, shadowFrames = 4, nextDrop = 2, warm = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    const deck = typeof deckOn !== 'undefined' && deckOn;
    if (!sec.offsetParent) return;
    if (loaded && warm === 0){ warm = 1; L && L.set('warm', .5);
      (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve()).catch(() => {}).then(() => { shadowFrames = 2; warm = 2; }); }
    if (warm === 1) return;                                    // shaders compiling in the background; don't stall on a half-ready scene
    if (warm >= 2 && warm < 5 && ++warm === 5){ L && L.g3Done(); }
    if (shown && loaded && (window.FROZEN || (deck && typeof pos !== 'undefined' && Math.abs(pos - 3) >= 1.05))) return;   // first frame always drawn, so the Figma view shows the hall; then frozen there
    if (sec.clientWidth !== size[0] || sec.clientHeight !== size[1]) resize();
    const cur = G.cur;
    if (cur !== lastCur){ walkFrom = cam.z; walkTo = stops[cur]; lastCur = cur; }
    cam.z += (stops[cur] - cam.z)*(1 - Math.exp(-dt*1.35));   // slower, unhurried walk
    G.walking = Math.abs(stops[cur] - cam.z) > 2.2;          // until nearly there, another swipe doesn't start the next step
    cam.look[0] += (cam.lookT[0] - cam.look[0])*(1 - Math.exp(-dt*3)); cam.look[1] += (cam.lookT[1] - cam.look[1])*(1 - Math.exp(-dt*3));
    const yawT = camera.aspect < 1 && cur < N - 1 ? -F[cur].side*.42 : 0; cam.yaw += (yawT - cam.yaw)*(1 - Math.exp(-dt*2.2));
    camera.position.set(cam.look[0]*.25, EYE + Math.sin(t*.7)*.01, cam.z);
    camera.rotation.set(.061 - cam.look[1]*.06, cam.yaw - cam.look[0]*.16, 0, 'YXZ');

    // picture lights come up as you approach; the one for this step is fully on. Far lamps stop casting shadows.
    F.forEach((f, k) => {
      const ahead = cam.z - f.z, want = k === cur ? 1 : Math.max(0, Math.min(.7, 1 - (ahead - 6)/26))*(ahead > -2 ? 1 : 0);
      lit[k] += (want - lit[k])*(1 - Math.exp(-dt*2.2));
      spots[k].intensity = 22*lit[k]; pmats[k].emissiveIntensity = .015 + .05*lit[k];
      bulbs[k].color.setRGB(.2 + 2.8*lit[k], .15 + 2.25*lit[k], .1 + 1.5*lit[k]);
      labs[k].opacity += ((k === cur ? .92 : .2) - labs[k].opacity)*(1 - Math.exp(-dt*3));
    });
    archLab.opacity += ((cur === N - 1 ? .92 : .2) - archLab.opacity)*(1 - Math.exp(-dt*3));
    flames.forEach(f => { f.quaternion.copy(camera.quaternion); if (f.material.uniforms) f.material.uniforms.uTime.value = t; });   // flames always face you
    emberU.uTime.value = t;
    wU.uTime.value = t;
    // now and then a drop lands somewhere ahead of you, so the surface is never dead still
    if (t > nextDrop){ nextDrop = t + 1.2 + Math.random()*2.2; rip[ripK++ % RIP].set((Math.random()*2 - 1)*(WALK_IN - .6), cam.z - 3 - Math.random()*14, t, .35 + Math.random()*.25); } dust.material.uniforms.uTime.value = t; finish.uniforms.uTime.value = t;


    if (shadowFrames > 0){ renderer.shadowMap.needsUpdate = true; shadowFrames--; }
    composer.render(dt); govern();
    if (!shown){ shown = true; sec.classList.add('gl-on'); }
  });
}
