/* "My story" gallery, WebGL, photoreal pass.
   Layout and behaviour measured from the corridor on 100yearsmonet.com (see .reanimate/gallery/spec.md); everything here is
   our own: physically based materials from CC0 scans (assets/tex/CREDITS.txt), real spot lights with soft shadows in the
   picture lamps, a mirror pool and film grain. Pictures are Tashi's Photoshop pieces.
   GALLERY (index.html) owns the steps, the journey text and input; this file draws and moves the camera to GALLERY.cur. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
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
  const ASPECT = { 'ps-10':1, 'ps-1':1080/608, 'ps-9':1080/900, 'ps-6':1080/790, 'ps-13':1542/1600, 'ps-12':1600/1066, 'ps-7':1200/971,
    'ps-2':1080/608, 'ps-3':1080/771, 'ps-4':1080/683, 'ps-5':1080/607, 'ps-8':1080/1019, 'ps-11':1, 'ps-14':1800/952 };
  const F = M.slice(0, N - 1).map((m, i) => {
    const a = ASPECT[m.img.match(/ps-\d+/)[0]] || 1.3, h = a > 1.25 ? 2.2 : 2.5, w = Math.min(3.7, h*a);
    return { i, side: i % 2 ? 1 : -1, z: Z0 - i*STEP, w, h, m, si: i };
  });
  // the rest of the Photoshop pieces from the old portfolio (G.X): one facing each story painting across the hall, then a
  // pair near the end before the door. They light up as you pass and open on click, but they are not story steps.
  const FX = (G.X || []).map((m, j) => {
    const a = ASPECT[m.img.match(/ps-\d+/)[0]] || 1.3, h = a > 1.25 ? 2.2 : 2.5, w = Math.min(3.7, h*a), facing = j < F.length;
    return facing ? { side: -F[j].side, z: F[j].z, w, h, m, si: j, extra: true }
                  : { side: (j - F.length) % 2 ? 1 : -1, z: F[F.length - 1].z - 8.5, w, h, m, si: F.length, extra: true };
  });
  const FA = F.concat(FX);   // every painting on the walls; F alone is the story steps
  const END = F[F.length - 1].z - 15, LEN = 4 - END, MID = (4 + END)/2;
  const stops = F.map(f => f.z + 12).concat([END + 15]);

  // ---- materials
  const plaster = (rx, ry, color) => new THREE.MeshStandardMaterial({ color, roughness: .95,
    map: T('assets/tex/plaster_col.jpg', rx, ry, true), normalMap: T('assets/tex/plaster_nrm.jpg', rx, ry), normalScale: new THREE.Vector2(.6, .6),
    roughnessMap: T('assets/tex/plaster_rgh.jpg', rx, ry) });
  const wallMat = plaster(LEN/3, CEIL/3, 0x23345f);
  // painted joinery: satin, a shade darker than the walls, with only a whisper of surface texture
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a2849, roughness: .42, metalness: 0, envMapIntensity: 5,
    normalMap: T('assets/tex/plaster_nrm.jpg', 2, 2), normalScale: new THREE.Vector2(.1, .1) });
  // the walls: the plaster scan plus broad, uneven variation in the paint (so the tiles never show), grime low down and
  // a soft shadow up under the cornice
  wallMat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWp = (modelMatrix*vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = `varying vec3 vWp;
      float wh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5453); }
      float wn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3. - 2.*f); return mix(mix(wh(i), wh(i + vec2(1, 0)), u.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), u.x), u.y); }
      ` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float mac = wn(vWp.zy*.3)*.55 + wn(vWp.zy*1.1 + 7.)*.3 + wn(vWp.zy*4.2 + 3.)*.15;
        diffuseColor.rgb *= .84 + .3*mac;
        diffuseColor.rgb *= mix(.7, 1., smoothstep(.15, 1.8, vWp.y))*mix(1., .78, smoothstep(${(CEIL - 1.6).toFixed(2)}, ${CEIL.toFixed(2)}, vWp.y));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor*(.82 + .3*mac), 0., 1.);');
  };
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

  // ---- wall mouldings: a profile [out from the wall, up] swept the length of the hall
  const DADO_Y = 1.02;
  const SKIRT = [[0, 0], [.032, 0], [.032, .22], [.027, .235], [.031, .25], [.031, .27], [.024, .3], [.013, .33], [.006, .345], [0, .345]];
  const DADO = [[0, -.035], [.013, -.035], [.021, -.022], [.029, 0], [.021, .02], [.026, .03], [.012, .046], [0, .05]];
  const CROWN = [[0, 0], [.03, 0], [.038, .04], [.055, .1], [.085, .17], [.125, .23], [.18, .29], [.235, .33], [.27, .38], [.29, .44], [.33, .47], [.35, .52], [.35, .58], [0, .58]];
  function wallRun(s, y0, prof){
    const sh = new THREE.Shape(); prof.forEach(([o, u], i) => i ? sh.lineTo(-s*o, u) : sh.moveTo(-s*o, u)); sh.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: LEN, bevelEnabled: false, curveSegments: 1 }), trimMat);
    m.position.set(s*HW, y0, END); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  }

  // ---- the hall
  [-1, 1].forEach(s => {
    add(new THREE.PlaneGeometry(LEN, CEIL), wallMat, s*HW, CEIL/2, MID, -s*Math.PI/2);
    const top = add(new THREE.PlaneGeometry(HW - WALK_IN, LEN), woodMat, s*(HW + WALK_IN)/2, WALK_Y, MID, 0, -Math.PI/2);
    top.geometry.setAttribute('uv1', top.geometry.attributes.uv);
    add(new THREE.BoxGeometry(.32, .2, LEN), stoneMat, s*(WALK_IN + .1), WALK_Y - .07, MID, 0, 0, [false, true]);      // stone kerb
    wallRun(s, WALK_Y, SKIRT); wallRun(s, DADO_Y, DADO); wallRun(s, CEIL - .58, CROWN);                                  // skirting, chair rail, crown
    // raised panels between the skirting and the chair rail, one draw call per wall
    { const pw = 1.5, gap = .22, n = Math.floor(LEN/(pw + gap)), ph = DADO_Y - .06 - (WALK_Y + .36) - .1;
      const im = new THREE.InstancedMesh(new RoundedBoxGeometry(.035, ph, pw, 3, .014), trimMat, n), o = new THREE.Object3D();
      for (let i = 0; i < n; i++){ o.position.set(s*(HW - .012), WALK_Y + .36 + .05 + ph/2, 4 - (i + .5)*(pw + gap)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
      im.receiveShadow = true; scene.add(im); }
    add(new THREE.BoxGeometry(.05, .05, LEN), brass, s*(HW - .025), 4.7, MID);                                           // picture rail
    for (let z = 2; z > END + 1; z -= 3.4){                                                                               // pilasters
      // keep clear of every painting, and of the wall to its right (as you face it) where its wall text appears when opened
      if (FA.some(f => { if (f.side !== s) return false; const a = f.w/2 + .6, b = f.w/2 + 2.52 + .45;
        return f.side < 0 ? z > f.z - b && z < f.z + a : z > f.z - a && z < f.z + b; })) continue;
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
  const studs = [], leafParts = [];
  [-1, 1].forEach(sd => {
    const c0 = scene.children.length, s0 = studs.length;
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

    leafParts.push({ sd, kids: scene.children.slice(c0), s0, s1: studs.length });
  });
  { const g = new THREE.SphereGeometry(.022, 12, 6, 0, Math.PI*2, 0, Math.PI/2); g.rotateX(Math.PI/2);
    leafParts.forEach(lp => { const sub = studs.slice(lp.s0, lp.s1), im = new THREE.InstancedMesh(g, iron, sub.length), o = new THREE.Object3D();
      sub.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; scene.add(im); lp.kids.push(im); }); }
  // each leaf hangs on its outer edge (x = ±r), so it can swing open away from the visitor
  const leaves = leafParts.map(({ sd, kids }) => { const pv = new THREE.Group(); pv.position.set(sd*r, 0, DZ); scene.add(pv); pv.updateMatrixWorld(true);
    kids.forEach(k => pv.attach(k)); pv.userData.sd = sd; return pv; });
  // what lies beyond the door: plain white light, unfogged and outside the tone curve so it reads as pure white
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(AW + 2, AH + 2), new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false, fog: false }));
  beyond.position.set(0, WALK_Y + AH/2, END - 1.4); beyond.visible = false; scene.add(beyond);
  const beyondLight = new THREE.PointLight(0xfff3e4, 0, 34, 1.6); beyondLight.position.set(0, WALK_Y + 2.6, END - .8); scene.add(beyondLight);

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
  const flames = [], torchLights = [], torchPos = [];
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
    const fy = y + .32, fz = tz - .055; torchPos.push(new THREE.Vector3(x, fy, fz));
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
    L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.bias = -.003; L.shadow.normalBias = .03; L.shadow.camera.near = .15; L.shadow.camera.far = 22; scene.add(L); torchLights.push(L);
  });


  // ---- picture frames: a carved moulding swept round the picture, mitred at the corners. Each profile point is
  //      [distance out from the picture edge, height off the wall, tone]; tone darkens the gilding in the hollows
  //      (age and dirt) and brightens the raised bead and the top round, where hands and light polish it.
  const SLIP = [[0, .086, .8], [.004, .095, .95], [.009, .099, 1], [.046, .099, 1], [.046, .09, .7]];
  const GILT = [[.044, .097, .45], [.046, .107, .7], [.05, .115, 1.05], [.055, .119, 1.2], [.06, .116, 1.05], [.063, .11, .7],
    [.067, .107, .42], [.073, .112, .48], [.081, .122, .6], [.091, .136, .8], [.099, .15, .95],
    [.105, .16, 1.05], [.113, .168, 1.2], [.123, .171, 1.25], [.133, .169, 1.15], [.141, .162, .95], [.146, .152, .78],
    [.149, .142, .6], [.155, .139, .72], [.165, .138, .75], [.169, .134, .62], [.171, .125, .5], [.171, .01, .35]];
  const gilt = new THREE.MeshPhysicalMaterial({ color: 0xcfa55f, metalness: 1, roughness: .34, envMapIntensity: 14, vertexColors: true });
  const linen = new THREE.MeshStandardMaterial({ color: 0xd8cfbb, roughness: .95, vertexColors: true });
  function moulding(w, h, prof, mat){
    const SEG = 28, pos = [], col = [], idx = [], P = prof.length, SO = 1.6, SZ = 1.15, TONE = 1.25;   // sized for pictures 2–3.7 m wide
    const wear = (x, y) => .9 + .1*Math.sin(x*23.1 + y*7.7)*Math.sin(x*5.3 - y*17.9) + .05*Math.sin(x*61 + y*53);   // uneven gilding
    for (let sd = 0; sd < 4; sd++){                                   // bottom, right, top, left, going round anticlockwise
      const base = pos.length/3;
      for (let i = 0; i < P; i++){
        const o = prof[i][0]*SO, z = .085 + (prof[i][1] - .085)*SZ, tone = prof[i][2]*TONE, X = w/2 + o, Y = h/2 + o;
        const C = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]], a = C[sd], b = C[(sd + 1) % 4];
        for (let j = 0; j <= SEG; j++){ const u = j/SEG, x = a[0] + (b[0] - a[0])*u, y = a[1] + (b[1] - a[1])*u;
          pos.push(x, y, z); const c = tone*wear(x, y); col.push(c, c*.97, c*.92); }
      }
      for (let i = 0; i < P - 1; i++) for (let j = 0; j < SEG; j++){
        const A = base + i*(SEG + 1) + j, B = A + 1, Dd = A + SEG + 1, Cc = Dd + 1;
        idx.push(A, Cc, B, A, Dd, Cc);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
  }
  // ---- frames: picture, liner, rounded gilt moulding, brass picture light with a real spot light
  const spots = [], bulbs = [], pmats = [], pics = [], grps = [];
  FA.forEach((f, k) => {
    const grp = new THREE.Group(); grps.push(grp); grp.position.set(f.side*HW, FC, f.z); grp.rotation.y = -f.side*Math.PI/2; scene.add(grp);
    const ptex = tex(f.m.img); const pmat = new THREE.MeshStandardMaterial({ map: ptex, emissiveMap: ptex, emissive: 0xffffff, emissiveIntensity: 0, roughness: .62, metalness: 0, envMapIntensity: .3 }); pmats.push(pmat);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), pmat); p.position.z = .085; p.receiveShadow = true; grp.add(p); p.userData.k = k; pics.push(p);
    grp.add(moulding(f.w, f.h, SLIP, linen), moulding(f.w, f.h, GILT, gilt));   // linen slip, then the carved gilt frame
    // picture lamp: brass hood on an arm
    const lw = Math.min(1.5, f.w*.5);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, lw, 20, 1, false, 0, Math.PI*1.3), brass); hood.rotation.z = Math.PI/2; hood.rotation.x = -.6; hood.position.set(0, f.h/2 + .42, .42); hood.castShadow = true; grp.add(hood);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .5, 10), brass); arm.rotation.x = Math.PI/2.7; arm.position.set(0, f.h/2 + .3, .21); arm.castShadow = true; grp.add(arm);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(lw*.92, .012, .03), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.6), fog: false })); bulb.position.set(0, f.h/2 + .37, .44); grp.add(bulb); bulbs.push(bulb.material);
    // where this painting's lamp would sit and aim; a real light from the shared pool (below) is moved here while it is lit
    const at = new THREE.Object3D(); at.position.set(0, f.h/2 + .45, .75); const aim = new THREE.Object3D(); aim.position.set(0, -FC + WALK_Y, .9);
    grp.add(at, aim); spots.push({ at, aim, intensity: 0 });
  });
  // lamp pool: six real spotlights shared by all the paintings and the wall lettering, so the light count (the main cost of
  // every lit pixel) stays at six however many paintings hang. The first two cast shadows; the rest light only.
  const POOL = [...Array(6)].map((_, i) => {
    const sp = new THREE.SpotLight(0xffe8d2, 0, 0, 1.15, 1, 2);
    if (i < 2){ sp.castShadow = true; sp.shadow.mapSize.set(512, 512); sp.shadow.bias = -.0012; sp.shadow.normalBias = .02; sp.shadow.radius = 6; sp.shadow.camera.near = .1; sp.shadow.camera.far = 9; }
    scene.add(sp, sp.target); sp.userData.src = null; return sp;
  });
  const _v = new THREE.Vector3();
  function assignPool(srcs){   // srcs: [{ at, aim, intensity, angle, color }]; the strongest get the lamps, with a little stickiness
    const want = srcs.filter(s => s.intensity > .05).sort((a, b) => b.intensity - a.intensity).slice(0, POOL.length);
    const free = POOL.filter(p => !want.includes(p.userData.src));
    for (const s of want){
      let p = POOL.find(q => q.userData.src === s);
      if (!p){
        p = free.shift(); if (!p) continue;
        if (POOL.indexOf(p) < 2) shadowFrames = Math.max(shadowFrames, 1);   // a shadow lamp moved: redraw its shadow once
        p.userData.src = s;
      }
      s.at.getWorldPosition(p.position); s.aim.getWorldPosition(_v); p.target.position.copy(_v); p.target.updateMatrixWorld();
      p.intensity = s.intensity; p.angle = s.angle || 1.15; p.color.setHex(s.color || 0xffe8d2);
    }
    // the shadow lamps (0, 1) go to the two strongest sources
    for (let i = 0; i < 2 && i < want.length; i++){ const p = POOL.find(q => q.userData.src === want[i]), o = POOL[i];
      if (p && p !== o){ const t = o.userData.src; o.userData.src = want[i]; p.userData.src = t; shadowFrames = Math.max(shadowFrames, 1);
        for (const q of [o, p]){ const s = q.userData.src; if (!s){ q.intensity = 0; continue; } s.at.getWorldPosition(q.position); s.aim.getWorldPosition(_v); q.target.position.copy(_v); q.target.updateMatrixWorld(); q.intensity = s.intensity; q.angle = s.angle || 1.15; q.color.setHex(s.color || 0xffe8d2); } } }
    for (const p of POOL) if (!want.includes(p.userData.src)){ p.userData.src = null; p.intensity = 0; }
  }

  // dim fill: deep blue sky light from above, nearly nothing from the black water
  const hemi = new THREE.HemisphereLight(0x2a3d78, 0x1a0e06, 4.4); scene.add(hemi);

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
      fragmentShader: /* glsl */`uniform vec3 color; uniform sampler2D tDiffuse; uniform sampler2D tNormal; uniform float uTime; uniform vec3 uFog; uniform vec4 uRip[${RIP}]; uniform vec3 uBL[18];
        varying vec4 vUv; varying vec3 vW;
        vec3 nrm(vec2 p){ return texture2D(tNormal, p).rgb*2. - 1.; }
        void main(){
          vec2 w = vW.xz; float t = uTime;
          vec3 n = nrm(w*.09 + vec2(t*.006, t*.004)) + nrm(w*.21 - vec2(t*.005, -t*.007)) + .6*nrm(w*.55 + vec2(-t*.011, t*.009));
          float camD = length(cameraPosition.xz - w); n.xy *= mix(1., .4, smoothstep(4., 30., camD));
          // ripples from a drop, after the Cauchy-Poisson solution for a point disturbance on still water: the phase is
          // G*t^2/(4r), so a train of rings grows outward, wider apart at the front and tighter towards the middle, with
          // new rings appearing as it travels. Height spreads out (1/sqrt r) and dies away; only the slope is used, so a
          // ripple shows only by bending the reflections, never as a painted ring. Rings finer than the pixels fade out.
          vec2 nr = vec2(0.); float spark = 0.; float fw = max(fwidth(w.x), fwidth(w.y));
          for (int i = 0; i < ${RIP}; i++){ vec2 d = w - uRip[i].xy; float age = t - uRip[i].z; float rr = length(d) + .001;
            if (age <= 0. || age > 6.) continue;
            float phi = 26.*age*age/rr, k = 26.*age*age/(rr*rr);
            float front = exp(-pow(rr/(.9*age + .12), 6.));
            float env = uRip[i].w*exp(-age*.7)*front*smoothstep(0., .08, rr)/sqrt(rr + .3);
            float aa = clamp(2. - k*fw/1.57, 0., 1.);
            nr += d/rr*cos(phi)*min(k, 40.)*.012*env*aa;
            spark += exp(-rr*rr*500.)*exp(-age*18.)*uRip[i].w; }
          n.xy += nr*1.5;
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
          col += vec3(.9, .85, .75)*spark*.15;                                    // the drop landing: a brief point of light
          // ring slopes that tilt towards you mirror the warm torches at the far end; sideways tilts catch the blue sky light
          col += vec3(1., .72, .45)*smoothstep(0., .3, nr.y)*.07*exp(-camD*.045) + vec3(.22, .28, .5)*smoothstep(.05, .4, abs(nr.x))*.025;
          col *= 1. - kerb*.45;                                                   // shadow under the kerb
          col += vec3(.6, .55, .5)*pow(kerb, 8.)*.03*exp(-camD*.04);              // thin wet line where water meets stone
          for (int i = 0; i < 18; i++){ vec2 d = w - uBL[i].xy; float r2 = dot(d, d);   // warm pools under the floating butter lamps
            col += vec3(1., .55, .22)*uBL[i].z*(exp(-r2*8.)*.09 + exp(-r2*.9)*.02); }
          col = mix(col, uFog, 1. - exp(-pow(length(toEye)*.018, 2.)));
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  water.rotation.x = -Math.PI/2; water.position.set(0, WATER_Y, MID); scene.add(water);
  const wU = water.material.uniforms; wU.uBL = { value: [...Array(18)].map(() => new THREE.Vector3()) };

  // ---- dust in the lamp light
  const DN = 260, dp = new Float32Array(DN*3), ds = new Float32Array(DN);
  for (let i = 0; i < DN; i++){ dp.set([(Math.random()*2 - 1)*HW*.9, .3 + Math.random()*5.5, 4 + Math.random()*(END - 4)], i*3); ds[i] = Math.random(); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(ds, 1));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
    vertexShader: /* glsl */`attribute float seed; uniform float uTime; uniform float uPx; varying float vA;
      void main(){ vec3 p = position; float t = uTime*.32 + seed*6.28;
        // each speck wanders on its own slow loop (about 5–10 cm a second) and rises, starting again at the bottom when it reaches the top
        p += vec3(sin(t*1.3) + .5*sin(t*2.9 + seed*9.)*.6, .55*sin(t*.9 + seed*3.), cos(t*1.1) + .5*cos(t*2.3 + seed*5.)*.6)*.38;
        p.y = .3 + mod(p.y - .3 + uTime*(.035 + .07*seed), 5.5);
        vec4 mv = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*mv; gl_PointSize = max(1., (1. + 1.6*seed)*6.*uPx/-mv.z);
        vA = (.4 + .6*(sin(uTime*.6 + seed*20.)*.5 + .5))*smoothstep(26., 2., -mv.z)*smoothstep(.3, .7, p.y)*smoothstep(5.8, 5.3, p.y); }`,   // fade at the bottom and top so the wrap never pops
    fragmentShader: /* glsl */`varying float vA; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .9, .79), smoothstep(.5, 0., r)*vA*.5); }` }));
  scene.add(dust);

  // ======== mystic (2026-12-17): mist on the water, floating butter lamps, motes that drift to where you
  //          look, incense smoke at the torches ========
  const SOFT = 1; camera.layers.enable(SOFT);   // the water's reflection camera sees layer 0 only, so soft layers here are drawn once, not twice
  const mysticU = { uTime: { value: 0 }, uFade: { value: 0 }, uL: { value: [...Array(6)].map(() => new THREE.Vector4()) } };

  // soft puffs: camera-facing quads drawn from one instanced mesh, each a slowly turning, animated wisp of noise. Used for
  // the ground mist (spread wall to wall) and the torch smoke (rising from the flames). They fade where they meet the floor
  // and walls, so no hard edge ever shows.
  const PUFF_V = /* glsl */`attribute vec4 aP; attribute vec4 aS; uniform float uTime; varying vec2 vUv; varying vec3 vW; varying float vA; varying float vSeed; varying float vLife;
    vec3 billboard(vec3 c, float size, float ang){ vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float cs = cos(ang), sn = sin(ang); vec2 p = vec2(position.x*cs - position.y*sn, position.x*sn + position.y*cs); return c + (r*p.x + u*p.y)*size; }`;
  const PUFF_F = /* glsl */`
    float puff(vec2 uv, float seed, float t){ vec2 q = uv*2. - 1.; float r = length(q);
      float n = fbm(uv*2.3 + seed*13.1 + vec2(t*.05, -t*.035))*.65 + fbm(uv*5.1 - seed*7.3 + vec2(-t*.07, t*.06))*.35;
      return smoothstep(1., .1, r + (n - .5)*.7)*smoothstep(.15, .8, n + .25*(1. - r)); }`;
  const puffGeo = (n, fill) => { const g = new THREE.InstancedBufferGeometry(); const b = new THREE.PlaneGeometry(1, 1);
    g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv);
    const P = new Float32Array(n*4), S = new Float32Array(n*4); for (let i = 0; i < n; i++) fill(i, P, S);
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = n; return g; };

  // -- mist: low drifting puffs over the water, the walkways and up against the walls, thicker near the floor
  const MN = 150;
  const mist = new THREE.Mesh(puffGeo(MN, (i, P, S) => {
    const lowness = Math.random();
    P.set([(Math.random()*2 - 1)*(HW - .6), .18 + lowness*lowness*.9, 3 - Math.random()*(3 - END - 1), 0], i*4);   // x, centre height, z
    S.set([1.8 + Math.random()*2.2, Math.random(), .5 + Math.random(), Math.random()*6.28], i*4);                     // size, seed, speed, angle
  }), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: mysticU,
    vertexShader: PUFF_V + /* glsl */`
      void main(){ float s = aS.y, t = uTime*aS.z;
        vec3 c = aP.xyz + vec3(sin(t*.07 + s*20.)*1.6 + uTime*.06, sin(t*.11 + s*9.)*.12, cos(t*.05 + s*14.)*1.4);   // wanders, and the whole bank creeps sideways
        c.x = mod(c.x + ${(HW - .6).toFixed(2)}, ${(2*(HW - .6)).toFixed(2)}) - ${(HW - .6).toFixed(2)};
        float cyc = fract(uTime*.018*aS.z + s);                       // each puff slowly forms, lingers and dissolves, then forms again
        vA = smoothstep(0., .25, cyc)*smoothstep(1., .7, cyc);
        vA *= smoothstep(${(HW - .6).toFixed(2)}, ${(HW - 2.).toFixed(2)}, abs(c.x));   // fades out before it wraps round to the far wall
        vSeed = s; vUv = uv; vec3 w = billboard(c, aS.x*(.85 + .3*cyc), aS.w + uTime*.012*(s - .5)); vW = w;
        gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`,
    fragmentShader: /* glsl */`uniform float uTime; uniform float uFade; uniform vec4 uL[6]; varying vec2 vUv; varying vec3 vW; varying float vA; varying float vSeed;` + FN + PUFF_F + /* glsl */`
      void main(){
        float d = puff(vUv, vSeed, uTime);
        vec3 toEye = cameraPosition - vW; float dist = length(toEye);
        d *= smoothstep(${WATER_Y.toFixed(2)}, ${(WATER_Y + .45).toFixed(2)}, vW.y)*smoothstep(1.6, .5, vW.y);    // soft where it meets the floor, thin above knee height
        d *= smoothstep(${HW.toFixed(2)}, ${(HW - .5).toFixed(2)}, abs(vW.x));                                     // soft against the walls
        d *= smoothstep(.8, 3.2, dist)*exp(-dist*.018);                                                            // never a blob in your face
        vec3 warm = vec3(0.); for (int i = 0; i < 6; i++){ vec3 q = uL[i].xyz - vW; warm += uL[i].w/(1. + dot(q, q)*.3); }
        vec3 col = vec3(.12, .145, .23) + vec3(1., .72, .45)*warm*.007;
        gl_FragColor = vec4(col, d*vA*.22*uFade);
      }` }));
  mist.frustumCulled = false; mist.layers.set(SOFT); mist.renderOrder = 2; scene.add(mist);

  // -- butter lamps: little brass bowls drifting on the water, each with a flame and a warm pool on the surface
  const NB = 18, bl = [...Array(NB)].map((_, i) => ({ x: (Math.random()*2 - 1)*(WALK_IN - .7), z: 2 - Math.random()*(2 - END - 3), ph: Math.random()*6.28, sp: .6 + Math.random()*.8 }));
  const bowlGeo = new THREE.LatheGeometry([[0, 0], [.05, 0], [.075, .03], [.09, .065], [.084, .07], [.07, .045], [0, .045]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  const bowls = new THREE.InstancedMesh(bowlGeo, new THREE.MeshStandardMaterial({ color: 0xc9953f, metalness: .85, roughness: .32, emissive: 0xff8a3c, emissiveIntensity: .0 }), NB);
  scene.add(bowls);
  const bPos = new Float32Array(NB*3), bSeed = new Float32Array(NB); for (let i = 0; i < NB; i++) bSeed[i] = Math.random();
  const bGeo = new THREE.BufferGeometry(); bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3)); bGeo.setAttribute('seed', new THREE.BufferAttribute(bSeed, 1));
  const bU = { uTime: { value: 0 }, uPx: { value: 1 }, uOn: { value: 0 } };
  const bFlame = new THREE.Points(bGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: bU,
    vertexShader: /* glsl */`attribute float seed; uniform float uPx; uniform float uOn; uniform float uTime; varying float vS; varying float vF;
      void main(){ vS = seed; vF = .82 + .18*sin(uTime*(7. + seed*5.) + seed*40.)*sin(uTime*3.1 + seed*9.);
        vec4 mv = modelViewMatrix*vec4(position + vec3(0., .1, 0.), 1.); gl_Position = projectionMatrix*mv; gl_PointSize = max(1., .5*900.*uPx/-mv.z)*uOn; }`,
    fragmentShader: /* glsl */`uniform float uTime; varying float vS; varying float vF;
      void main(){ vec2 q = gl_PointCoord*2. - 1.; q.y = -q.y;
        q.x += sin(uTime*6. + vS*30.)*.05*(q.y + 1.);
        float r = length(vec2(q.x/(.2*(1.15 - q.y*.75)), (q.y + .25)/.5));      // a small teardrop, narrowing upward
        float body = smoothstep(1., .45, r), core = smoothstep(.55, .0, r);
        float glow = exp(-dot(q, q)*3.5)*.35;
        vec3 col = vec3(1., .5, .16)*body + vec3(1., .9, .7)*core*.9 + vec3(1., .55, .2)*glow;
        gl_FragColor = vec4(col*vF, 1.); }` }));
  scene.add(bFlame);
  const blU = wU.uBL.value;   // (x, z, strength) for the warm pools drawn in the water shader
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
  function driftLamps(t, on){
    for (let i = 0; i < NB; i++){ const b = bl[i];
      const x = Math.max(-WALK_IN + .45, Math.min(WALK_IN - .45, b.x + Math.sin(t*.045*b.sp + b.ph)*.7)), z = b.z + Math.sin(t*.03*b.sp + b.ph*2.)*1.4;
      const y = WATER_Y - .02 + Math.sin(t*1.1 + b.ph)*.008;
      _e.set(Math.sin(t*.9 + b.ph)*.05, t*.05 + b.ph, Math.cos(t*.8 + b.ph)*.05); _q.setFromEuler(_e);
      bowls.setMatrixAt(i, _m4.compose(_p.set(x, y, z), _q, _one)); bPos.set([x, y, z], i*3); blU[i].set(x, z, on*(.85 + .15*Math.sin(t*7.3 + b.ph*9.)));
    }
    bowls.instanceMatrix.needsUpdate = true; bGeo.attributes.position.needsUpdate = true; bowls.material.emissiveIntensity = .25*on; bU.uOn.value = on;
  }

  // -- motes that notice you: some of the dust drifts toward where you look, and gathers at the painting under the mouse
  const moteAt = new THREE.Vector4(0, 2, 0, 0), moteT = new THREE.Vector3(0, 2, 0); let moteW = 0, moteSeen = -9;
  dust.material.uniforms.uAt = { value: moteAt };
  dust.material.vertexShader = dust.material.vertexShader
    .replace('uniform float uPx;', 'uniform float uPx; uniform vec4 uAt;')
    .replace('vec4 mv = modelViewMatrix*vec4(p, 1.);', `float pull = uAt.w*step(seed, .45)*smoothstep(6.5, 1.5, distance(p, uAt.xyz));
        vec3 orbit = uAt.xyz + vec3(sin(t*1.6 + seed*50.), .6*cos(t*1.3 + seed*31.), cos(t*1.9 + seed*17.))*(.35 + 1.1*seed);
        p = mix(p, orbit, pull*.8);
        vec4 mv = modelViewMatrix*vec4(p, 1.);`)
    .replace('vA = (', 'vA = (1. + pull*1.2)*(');
  dust.material.needsUpdate = true;

  // -- torch smoke: a stream of puffs from each flame that rise, slow, widen, curl sideways and fade
  const SN = 70, smokeSrc = torchPos.map(p => new THREE.Vector3(p.x, p.y + .72, p.z));
  const smoke = new THREE.Mesh(puffGeo(SN*smokeSrc.length, (i, P, S) => { const p = smokeSrc[i % smokeSrc.length];
    P.set([p.x, p.y, p.z, Math.random()], i*4); S.set([1, Math.random(), .8 + Math.random()*.4, Math.random()*6.28], i*4); }),
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: mysticU,
    vertexShader: PUFF_V + /* glsl */`
      void main(){ float s = aS.y, life = fract(uTime*.11*aS.z + aP.w);   // each puff lives about nine seconds
        float rise = 3.*(1. - exp(-life*1.3));                              // quick off the flame, slowing as it cools
        vec3 c = aP.xyz + vec3(0., rise, 0.);
        c.x += (sin(life*5. + s*30.)*.25 + sin(uTime*.3 + s*6.)*.15)*life + .35*life*life;   // curls, and a faint draught leans it
        c.z += cos(life*4. + s*17.)*.18*life + .25*life;
        vA = smoothstep(0., .08, life)*pow(1. - life, 1.6); vLife = life; vSeed = s; vUv = uv;
        vec3 w = billboard(c, .3 + 1.5*life, aS.w + life*(s - .5)*3.); vW = w;
        gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`,
    fragmentShader: /* glsl */`uniform float uTime; uniform float uFade; varying vec2 vUv; varying vec3 vW; varying float vA; varying float vSeed; varying float vLife;` + FN + PUFF_F + /* glsl */`
      void main(){ float d = puff(vUv, vSeed, uTime*(1. + vSeed));
        vec3 col = mix(vec3(.42, .27, .16), vec3(.17, .18, .23), smoothstep(.0, .35, vLife));   // lit by the flame low down, cool grey higher
        gl_FragColor = vec4(col, d*vA*.11*uFade); }` }));
  smoke.frustumCulled = false; smoke.layers.set(SOFT); smoke.renderOrder = 4; scene.add(smoke);


  // ---- post: grain, vignette, colour grade and a touch of lens fringing
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  // (the bloom pass was off since v10 and is now removed: it only allocated image buffers)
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
        float lum = dot(col, vec3(.299, .587, .114));
        col = mix(col, col*vec3(.8, .9, 1.28) + vec3(.003, .005, .016), smoothstep(.22, .0, lum)*.65);   // shadows lean indigo
        col = mix(col, col*vec3(1.08, 1., .85), smoothstep(.3, .85, lum)*.5);                             // highlights lean gold
        col *= mix(.12, 1., smoothstep(1., .62, vUv.y));          // top of the frame falls away into black
        col *= mix(.6, 1., smoothstep(0., .12, vUv.y));
        col += (h(vUv*uRes + fract(uTime)*311.) - .5)*.035;
        gl_FragColor = vec4(col, 1.); }` });
  composer.addPass(finish);
  window.__G3 = { finish, composer, renderer, scene, get water(){ return water; }, get camera(){ return camera; }, get pics(){ return pics; }, get quality(){ return quality; } };   // for checks

  // ---- camera and pointer
  const cam = { z: stops[0] + 10, v: 0, look: [0, 0], lookT: [0, 0], yaw: 0 };   // v: walking speed, so a walk can build up and settle
  camera.position.set(0, EYE, cam.z);
  const clock = new THREE.Clock();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y), hit = new THREE.Vector3();
  let ripK = 0, lastRip = 0, lastHit = null;
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || !e.pointerType){ cam.lookT = [e.clientX/innerWidth - .5, e.clientY/innerHeight - .5]; hover(e); }
    const rc = cv.getBoundingClientRect(); if (!rc.width) return;
    ndc.set(((e.clientX - rc.left)/rc.width)*2 - 1, -((e.clientY - rc.top)/rc.height)*2 + 1); ray.setFromCamera(ndc, camera);
    moteT.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 6); moteSeen = clock.elapsedTime;
    if (!ray.ray.intersectPlane(waterPlane, hit) || Math.abs(hit.x) > WALK_IN) return;
    const now = clock.elapsedTime; if (now - lastRip < .12 || (lastHit && lastHit.distanceTo(hit) < .35)) return;
    lastRip = now; lastHit = hit.clone(); rip[ripK++ % RIP].set(hit.x, hit.z, now, .7);
  }, { passive: true });
  const veil = document.createElement('div'); veil.className = 'g-white'; veil.setAttribute('aria-hidden', 'true'); sec.append(veil);
  let doorP = 0, doorShown = -1, handed = false;
  G.doorOpen = false;
  G.onEnter = () => { cam.z = stops[0] + 10; cam.v = 0; G.doorOpen = false; doorP = 0; };   // further back than this puts the camera outside the hall (a framed box on screen)

  // ---- warm-up, the first time the gallery is entered on a visit: the hall is dark, "This is my story" shows, the lamps
  //      switch on in pairs from near to far, then the camera walks in. A swipe or key skips to the end (G.skipIntro).
  //      intro: 'pending' (dark, waiting) -> seconds since it began -> 'done'. Reduced motion never loads this file.
  let intro = 'pending';
  const T_LAMP = .6, T_PAIR = .28, T_TORCH = T_LAMP + Math.ceil(F.length/2)*T_PAIR, T_WALK = 1.6, T_TEXT = 2.4, T_END = 4;
  const ease = x => { x = Math.max(0, Math.min(1, x)); return x*x*(3 - 2*x); };
  const flick = s => s < 0 ? 0 : s < .06 ? 1 : s < .12 ? .15 : s < .19 ? .85 : s < .25 ? .35 : 1;   // a lamp catching
  const titleEl = document.createElement('p'); titleEl.className = 'g-intro'; titleEl.setAttribute('aria-hidden', 'true');
  titleEl.textContent = 'This is my story'; sec.append(titleEl); sec.classList.add('intro');
  const reveal = () => { if (!sec.classList.contains('intro')) return; sec.classList.remove('intro');
    // fade each element up to its own resting opacity, not to 1: the door's white veil rests at 0 and the pool/arch layers
    // are partly see-through, so fading them to 1 flashed the screen white and then snapped back
    [...sec.children].forEach(el => { if (el === titleEl || el.classList.contains('g-gl')) return;
      const to = +getComputedStyle(el).opacity; if (to > 0) el.animate([{ opacity: 0 }, { opacity: to }], { duration: 900, easing: 'ease-out' }); }); };
  const finishIntro = () => { intro = 'done'; G.intro = false; titleEl.classList.remove('on'); reveal(); };
  G.intro = false;

  // ---- look closer: hovering a painting brightens its lamp; a click glides the camera square in front of it and shows
  //      a museum wall label beside it. Esc, the label's Back button, a click off the painting or a scroll goes back.
  let focusK = -1, showK = 0, hoverK = -1, fa = 0;
  // every glide (walk → painting, painting → painting, painting → walk) starts from a frozen snapshot of the camera and takes longer the farther it goes
  const gFrom = { p: new THREE.Vector3(), rx: 0, ry: 0 }, gTo = { p: new THREE.Vector3(), rx: 0, ry: 0 }; let gP = 1, gD = 1.2;
  const glideStart = (dist, inward) => { gFrom.p.copy(camera.position); gFrom.rx = camera.rotation.x; gFrom.ry = camera.rotation.y;
    gP = 0; gD = inward ? Math.min(3.4, Math.max(1.2, 1.05 + dist*.06)) : Math.min(3.0, Math.max(1.0, .9 + dist*.055)); };
  const pray = new THREE.Raycaster(), pndc = new THREE.Vector2();
  const GIx = () => typeof GI !== 'undefined' ? GI : 2;
  const isDeck = () => typeof deckOn !== 'undefined' && deckOn;
  const live = () => { if (!sec.offsetParent || window.FROZEN || intro !== 'done') return false;
    if (isDeck()) return typeof pos !== 'undefined' && Math.abs(pos - GIx()) < .05;
    const r = sec.getBoundingClientRect(); return r.top < innerHeight*.3 && r.bottom > innerHeight*.7; };
  const pick = e => { const rc = cv.getBoundingClientRect(); if (!rc.width) return -1;
    pndc.set(((e.clientX - rc.left)/rc.width)*2 - 1, -((e.clientY - rc.top)/rc.height)*2 + 1); pray.setFromCamera(pndc, camera);
    const h = pray.intersectObjects(pics, false)[0]; return h && h.distance < 34 ? h.object.userData.k : -1; };
  function hover(e){ const k = live() && fa < .02 || focusK >= 0 ? pick(e) : -1;
    if (k !== hoverK){ hoverK = k; sec.style.cursor = k >= 0 && k !== focusK ? 'pointer' : ''; }
    if (focusK >= 0 && wallLabel){ const hp = hitPlacard(e); if (hp && hp.link) sec.style.cursor = 'pointer'; else if (hoverK < 0 || hoverK === focusK) sec.style.cursor = ''; } }
  const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  // ---- wall placard (wide screens): the label as a real cream placard on a thin board, hung on the wall to the right of
  //      the painting, top-aligned with the picture. Drawn into a canvas; the GitHub link on it stays clickable.
  const PW = 2.15, PPM = 1100, FRW = .27, PGAP = .35;          // placard width (m), canvas px per metre, frame width, gap
  const pcv = document.createElement('canvas'), pcx = pcv.getContext('2d');
  const ptex = new THREE.CanvasTexture(pcv); ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = maxAniso;
  const plMat = new THREE.MeshStandardMaterial({ map: ptex, transparent: true, opacity: 0, roughness: .6, metalness: 0, depthWrite: false,
    emissive: 0xffffff, emissiveMap: ptex, emissiveIntensity: .14 });   // cream lettering applied to the wall, lit by its own lamp
  const bdMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b3, roughness: .9, transparent: true, opacity: 0 });
  const placard = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), plMat), board = new THREE.Mesh(new THREE.BoxGeometry(1, 1, .02), bdMat);
  placard.position.z = .004; board.visible = false;
  // a small warm spotlight above the lettering, always in the scene (at zero when unused) so opening a painting never
  // changes the light count and never makes the shaders rebuild
  const plLamp = { at: new THREE.Object3D(), aim: new THREE.Object3D(), intensity: 0, angle: .85, color: 0xffe2c4 };   // lit by a pool lamp
  plLamp.at.position.set(0, 1.4, 1.1);
  const plG = new THREE.Group(); plG.add(board, placard, plLamp.at, plLamp.aim);
  grps[0].add(plG);
  let plH = 1, linkBox = null, plOn = 0, wallLabel = false;
  const wrap = (txt, maxW) => { const out = []; let line = ''; for (const w of String(txt).split(' ')){ const t = line ? line + ' ' + w : w;
    if (pcx.measureText(t).width > maxW && line){ out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; };
  function drawPlacard(k){
    const m = FA[k].m, W = Math.round(PW*PPM), P = 150, IW = W - 2*P;
    // two passes: measure, then draw at the measured height
    const run = draw => { let y = P; const put = (font, color, txt, lh, ls = '0px', under = false) => { pcx.font = font; pcx.letterSpacing = ls;
        const lines = wrap(txt, IW); lines.forEach(l => { y += lh; if (draw){ pcx.fillStyle = color; pcx.fillText(l, P, y - lh*.28);
          if (under){ const w = pcx.measureText(l).width; pcx.fillRect(P, y - lh*.18, w, 3); linkBox = [P, y - lh, P + w, y]; } } }); };
      // title and one paragraph, nothing else (Tashi, 2026-12-17)
      // a gilt mark like the frames: a small diamond and a fine line, then the title, a gold rule, the paragraph
      if (draw){ const g = pcx.createLinearGradient(P, 0, P + 620, 0); g.addColorStop(0, '#e2bd72'); g.addColorStop(1, 'rgba(217,179,106,0)');
        pcx.save(); pcx.translate(P + 30, y + 30); pcx.rotate(Math.PI/4); pcx.fillStyle = '#e2bd72'; pcx.fillRect(-21, -21, 42, 42);
        pcx.fillStyle = 'rgba(10,14,28,.9)'; pcx.fillRect(-9, -9, 18, 18); pcx.restore();   // a hollow gilt diamond
        pcx.fillStyle = g; pcx.fillRect(P + 82, y + 27, 620, 6); }
      y += 96;
      put('400 236px "Cormorant Garamond", Georgia, serif', '#ecd9ab', m.cap || 'Untitled', 226);
      if (m.note){ y += 44;
        if (draw){ const g = pcx.createLinearGradient(P, 0, P + 460, 0); g.addColorStop(0, 'rgba(226,189,114,.95)'); g.addColorStop(1, 'rgba(226,189,114,0)'); pcx.fillStyle = g; pcx.fillRect(P, y, 460, 6); }
        y += 64; put('400 116px "Cormorant Garamond", Georgia, serif', 'rgba(243,235,214,.92)', m.note, 158); }
      return y + P; };
    linkBox = null; pcv.width = W; pcv.height = 8; const H = Math.ceil(run(false));
    pcv.width = W; pcv.height = H; pcx.clearRect(0, 0, W, H);
    // (no card: the letters sit straight on the wall)
    run(true); ptex.dispose(); ptex.needsUpdate = true;   // dispose first: the canvas size changes, and a GPU texture keeps its first size
    plH = H/PPM; placard.scale.set(PW, plH, 1); board.scale.set(PW + .03, plH + .03, 1);
    const f = FA[k]; plG.position.set(f.w/2 + FRW + PGAP + PW/2, plH <= f.h + .3 ? 0 : f.h/2 - plH/2, .02); grps[k].add(plG);   // centred on the painting's height
    plLamp.at.position.set(0, plH/2 + 1.1, 1.25); plLamp.aim.position.set(0, -plH*.32, 0);   // light falls on the text, not the wall above it
  }
  document.fonts && document.fonts.load('500 25px "JetBrains Mono"').catch(() => {});
  const backBtn = document.createElement('button'); backBtn.type = 'button'; backBtn.className = 'g-back'; backBtn.innerHTML = '← Back <kbd>Esc</kbd>';
  backBtn.addEventListener('click', ev => { ev.stopPropagation(); unfocus(); }); sec.append(backBtn);
  const hitPlacard = e => { if (plOn < .5) return null; const rc = cv.getBoundingClientRect();
    pndc.set(((e.clientX - rc.left)/rc.width)*2 - 1, -((e.clientY - rc.top)/rc.height)*2 + 1); pray.setFromCamera(pndc, camera);
    const h = pray.intersectObject(placard, false)[0]; if (!h) return null;
    const x = h.uv.x*pcv.width, y = (1 - h.uv.y)*pcv.height; return { link: !!(linkBox && x >= linkBox[0] - 8 && x <= linkBox[2] + 8 && y >= linkBox[1] - 6 && y <= linkBox[3] + 8) }; };
  const wlabel = document.createElement('aside'); wlabel.className = 'g-label'; wlabel.setAttribute('aria-live', 'polite'); sec.append(wlabel);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function fill(k){ const m = FA[k].m;
    wlabel.innerHTML = `<h3>${esc(m.cap || 'Untitled')}</h3>${m.note ? `<p class="gl-note">${esc(m.note)}</p>` : ''}
      <button type="button" class="gl-back">← Back <kbd>Esc</kbd></button>`;
    wlabel.querySelector('.gl-back').addEventListener('click', ev => { ev.stopPropagation(); unfocus(); }); }
  // close-up: stand square in front of painting k (framing it with its wall text on wide screens)
  function focusPose(k, out){
    const f = FA[k], sd = f.side, tn = Math.tan(camera.fov*Math.PI/360), asp = camera.aspect, wide = asp >= 1;
    let D, sh = 0, cy = 0;
    if (wide && wallLabel){
      const left = -(f.w/2 + FRW), right = f.w/2 + FRW + PGAP + PW, top = f.h/2 + FRW, bot = Math.min(-f.h/2 - FRW, f.h/2 - plH - .02);
      D = Math.max((top - bot)/(.74*2*tn), (right - left)/(.86*2*tn*asp)); sh = (left + right)/2; cy = (top + bot)/2;
    } else D = Math.max((f.h + .45)/(.6*2*tn), (f.w + .45)/((wide ? .55 : .86)*2*tn*asp));
    D = Math.min(HW + 2.5, D);
    out.p.set(sd*(HW - D), FC + cy, f.z + sd*sh); out.rx = 0; out.ry = sd < 0 ? Math.PI/2 : -Math.PI/2; return out;
  }
  function focusOn(k){ if (k === focusK) return; fill(k); wallLabel = camera.aspect >= 1; sec.classList.toggle('wall-label', wallLabel);
    if (wallLabel){ plOn = 0; drawPlacard(k); }
    focusK = showK = k; focusPose(k, gTo); glideStart(camera.position.distanceTo(gTo.p), true); G.focus = true; sec.classList.add('focus'); sec.style.cursor = ''; }
  function unfocus(){ if (focusK < 0) return; glideStart(Math.abs(camera.position.z - cam.z) + Math.abs(camera.position.x), false); focusK = -1; G.focus = false; sec.classList.remove('focus'); }
  G.focus = false; G.unfocus = unfocus;
  addEventListener('click', e => { if (!live() || e.target.closest('.g-label, a, button, #pager, #ovbtn')) return;
    if (focusK >= 0 && wallLabel){ const hp = hitPlacard(e); if (hp){ if (hp.link && FA[focusK].m.proj) window.open(FA[focusK].m.proj.link, '_blank', 'noopener'); return; } }
    const k = pick(e); if (k >= 0) focusOn(k); else unfocus(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && focusK >= 0){ e.stopImmediatePropagation(); unfocus(); } }, { capture: true });
  addEventListener('scroll', () => { if (!isDeck()) unfocus(); }, { passive: true });   // phones: scrolling on closes it
  G.skipIntro = () => { if (typeof intro === 'number') finishIntro(); };

  const txt = sec.querySelector('.g-txt');
  const maxQ = Math.min(devicePixelRatio || 1, 1.5), minQ = Math.min(maxQ, (devicePixelRatio || 1) > 1 ? 1 : .75); let quality = maxQ;
  let walkFrom = cam.z, walkTo = stops[0], lastCur = -1, size = [0, 0], arrivedAt = 0, burnt = false;
  const story = sec.querySelector('.g-story');
  const lit = FA.map(() => 0);

  function resize(){
    const w = sec.clientWidth, h = sec.clientHeight; if (!w || !h) return; size = [w, h];
    const dpr = quality;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr); composer.setSize(w, h);
    camera.aspect = w/h; camera.fov = w/h < 1.2 ? 62 : 50; camera.updateProjectionMatrix();
    water.getRenderTarget().setSize(Math.round(w*dpr*.5), Math.round(h*dpr*.5));
    finish.uniforms.uRes.value.set(w*dpr, h*dpr); dust.material.uniforms.uPx.value = h*dpr/900; emberU.uPx.value = h*dpr/900; bU.uPx.value = h*dpr/900;
  }
  // frame-time governor: if frames run slow, draw fewer pixels; if there's headroom, step back up
  let ft = [], lastNow = performance.now();
  function govern(){
    const now = performance.now(), d = now - lastNow; lastNow = now; if (d > 200) { ft = []; return; }   // tab was hidden or paused
    ft.push(d); if (ft.length < 40) return;
    const avg = ft.reduce((a, b) => a + b, 0)/ft.length; ft = [];
    const next = avg > 22 ? quality - .25 : avg < 14 && quality < maxQ ? quality + .25 : quality;
    const q = Math.max(minQ, Math.min(maxQ, next));
    if (q !== quality && Math.abs(cam.v) < .2){ quality = q; resize(); shadowFrames = 1; }   // resizing reallocates every buffer: never mid-walk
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
    if (shown && loaded && (window.FROZEN || (deck && typeof pos !== 'undefined' && Math.abs(pos - (typeof GI !== 'undefined' ? GI : 2)) >= .98))) return;   // not while the Field (or another screen) fills the view   // first frame always drawn, so the Figma view shows the hall; then frozen there
    if (sec.clientWidth !== size[0] || sec.clientHeight !== size[1]) resize();
    const cur = G.cur;
    if (intro === 'pending'){
      const GIx = typeof GI !== 'undefined' ? GI : 2, r = deck ? null : sec.getBoundingClientRect();
      const live = deck ? !window.FROZEN && typeof pos !== 'undefined' && Math.abs(pos - GIx) < .05   // only once the view has zoomed back in
                        : r.top < innerHeight*.4 && r.bottom > innerHeight*.6;
      if (live){ intro = 0; G.intro = true; titleEl.classList.add('on'); }
    } else if (typeof intro === 'number'){
      intro += dt;
      if (intro >= T_WALK) titleEl.classList.remove('on');
      if (intro >= T_TEXT) reveal();
      if (intro >= T_END) finishIntro();
    }
    const it = intro === 'pending' ? 0 : intro === 'done' ? 99 : intro;
    const boost = it < 2.8 ? 1 : 1 - ease((it - 2.8)/1.2);   // during the warm-up every lamp glows; afterwards back to the normal rule
    const room = .42 + .58*ease((it - .3)/1.7), gT = flick(it - T_TORCH);   // never pitch black: the hall waits in faint moonlight
    renderer.toneMappingExposure = .3 + .7*room; hemi.intensity = 4.4*room;
    doorLight.intensity = 55*gT; torchLights.forEach(l => { l.intensity = 16*gT; });
    if (cur !== lastCur){ walkFrom = cam.z; walkTo = stops[cur]; lastCur = cur; }
    // the walk: a critically damped spring (exact for any frame time), so speed builds from zero, glides, and settles with no
    // overshoot; a new target mid-walk keeps the current speed instead of jerking. W = 2.1 settles in about the same 2.2 s as before.
    if (it >= T_WALK){ const W = 2.1, x = cam.z - stops[cur], n = cam.v + W*x, e = Math.exp(-W*dt);
      cam.z = stops[cur] + (x + n*dt)*e; cam.v = (cam.v - W*n*dt)*e; }
    {
      // the door at the end: one more swipe opens it (2.8 s). 0-45% the leaves swing open and light pours in,
      // 15-100% the camera walks through, 55-100% the screen goes white. A swipe back runs it in reverse.
      const goal = G.doorOpen && cur === N - 1 ? 1 : 0;
      doorP += Math.sign(goal - doorP)*Math.min(Math.abs(goal - doorP), dt/2.8);
      if (doorP > 0 || doorShown !== 0){
        const swing = ease(doorP/.45), glow = ease(doorP/.35), push = ease((doorP - .15)/.85), white = ease((doorP - .55)/.45);
        leaves.forEach(pv => { pv.rotation.y = -pv.userData.sd*swing*1.8; });
        beyond.visible = doorP > 0; beyond.material.color.setScalar(glow);
        beyondLight.intensity = 90*glow;
        if (doorP > 0){ cam.z = stops[N - 1] + (END - 1.1 - stops[N - 1])*push; cam.v = 0; }
        veil.style.opacity = white.toFixed(3);
        doorShown = doorP;
      }
      // fully white: hand over to the Field screen (a cut while both are white)
      if (doorP >= 1 && G.doorOpen && !handed){ handed = true; setTimeout(() => { if (G.doorOpen && window.FIELD) window.FIELD.enterFromWhite(); }, 250); }
      if (doorP < 1) handed = false;
    }
    G.walking = Math.abs(stops[cur] - cam.z) > 2.2;          // until nearly there, another swipe doesn't start the next step
    cam.look[0] += (cam.lookT[0] - cam.look[0])*(1 - Math.exp(-dt*3)); cam.look[1] += (cam.lookT[1] - cam.look[1])*(1 - Math.exp(-dt*3));
    const yawT = camera.aspect < 1 && cur < N - 1 ? -F[cur].side*.42 : 0; cam.yaw += (yawT - cam.yaw)*(1 - Math.exp(-dt*2.2));
    // the head follows the mouse: a small drift in the middle third, then turning toward the edges (up to about 65°)
    const lx = cam.look[0], turn = lx*.32 + Math.sign(lx)*Math.pow(ease((Math.abs(lx) - .15)/.35), 1.4)*.82;
    let px = lx*.25, py = EYE + Math.sin(t*.7)*.01, pz = cam.z, rx = .061 - cam.look[1]*.12, ry = cam.yaw - turn;
    // close-up: glide to stand square in front of the painting, which sits a little left of centre to leave room for the label
    // the walk pose (px…ry) is where the camera would be with nothing open; a glide blends from the snapshot toward the walk pose or a painting
    if (focusK >= 0) focusPose(showK, gTo); else { gTo.p.set(px, py, pz); gTo.rx = rx; gTo.ry = ry; }
    if (gP < 1){ gP = Math.min(1, gP + dt/gD); const e2 = gP*gP*(3 - 2*gP);
      px = gFrom.p.x + (gTo.p.x - gFrom.p.x)*e2; py = gFrom.p.y + (gTo.p.y - gFrom.p.y)*e2; pz = gFrom.p.z + (gTo.p.z - gFrom.p.z)*e2;
      rx = gFrom.rx + (gTo.rx - gFrom.rx)*e2; ry = gFrom.ry + (gTo.ry - gFrom.ry)*e2;
      fa = focusK >= 0 ? e2 : 1 - e2;
    } else { fa = focusK >= 0 ? 1 : 0; if (focusK >= 0){ px = gTo.p.x; py = gTo.p.y; pz = gTo.p.z; rx = gTo.rx; ry = gTo.ry; } }
    camera.position.set(px, py, pz);
    camera.rotation.set(rx, ry, 0, 'YXZ');
    { const want = focusK >= 0 && wallLabel && fa > .8 ? 1 : 0; plOn += (want - plOn)*(1 - Math.exp(-dt*(want ? 5 : 9)));
      plMat.opacity = plOn; plLamp.intensity = 16*plOn; }

    // picture lights come up as you approach; the one for this step is fully on. Far lamps stop casting shadows.
    FA.forEach((f, k) => {
      const ahead = cam.z - f.z, want = (k === cur && !f.extra) || k === focusK ? 1 : Math.max(k === hoverK ? .9 : 0, Math.max(0, Math.min(.7, 1 - (ahead - 6)/26))*(ahead > -2 ? 1 : 0));
      lit[k] += (want - lit[k])*(1 - Math.exp(-dt*2.2));
      const g = flick(it - (T_LAMP + (f.si >> 1)*T_PAIR)), lk = Math.max(lit[k], .55*g*boost), b = .08 + .92*g;
      const breathe = .5 + .5*Math.sin(t*.8 + k*1.7);
      spots[k].intensity = 22*lk*g; pmats[k].emissiveIntensity = (.015 + .05*lk + .03*lk*breathe)*g;
      bulbs[k].color.setRGB((.2 + 2.8*lk)*b, (.15 + 2.25*lk)*b, (.1 + 1.5*lk)*b);
    });
    assignPool(spots.concat([plLamp]));
    flames.forEach(f => { f.scale.setScalar(Math.max(.001, gT)); f.quaternion.copy(camera.quaternion); if (f.material.uniforms) f.material.uniforms.uTime.value = t; });   // flames always face you
    emberU.uTime.value = t;
    wU.uTime.value = t;
    // now and then a drop lands somewhere ahead of you, so the surface is never dead still
    if (t > nextDrop){ nextDrop = t + 1.2 + Math.random()*2.2; const dz = 3 + Math.random()*14; rip[ripK++ % RIP].set((Math.random()*2 - 1)*(WALK_IN - .6), cam.z - dz, t, .35 + Math.random()*.25); } dust.material.uniforms.uTime.value = t; finish.uniforms.uTime.value = t;


    // mystic: mist, butter lamps, smoke, motes
    mysticU.uTime.value = t; mysticU.uFade.value = room; bU.uTime.value = t;
    POOL.forEach((p, i) => mysticU.uL.value[i].set(p.position.x, p.position.y, p.position.z, p.intensity));
    driftLamps(t, gT);
    { const hk = hoverK >= 0 ? hoverK : focusK; let wT = 0;
      if (hk >= 0){ grps[hk].getWorldPosition(_p); _p.x -= FA[hk].side*.7; wT = 1; } else if (t - moteSeen < 2.5){ _p.copy(moteT); wT = .7; }
      if (wT) { const a = 1 - Math.exp(-dt*1.2); moteAt.x += (_p.x - moteAt.x)*a; moteAt.y += (_p.y - moteAt.y)*a; moteAt.z += (_p.z - moteAt.z)*a; }
      moteW += (wT - moteW)*(1 - Math.exp(-dt*.8)); moteAt.w = moteW; }

    if (shadowFrames > 0){ renderer.shadowMap.needsUpdate = true; shadowFrames--; }
    if (doorP < 1 || !shown){ composer.render(dt); govern(); }   // fully white: nothing to see, leave the GPU to the Field screen
    if (!shown){ shown = true; sec.classList.add('gl-on'); }
  });
}
