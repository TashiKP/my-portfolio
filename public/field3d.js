/* "Field": the screen beyond the gallery door. White → clouds → one swipe tilts the camera down onto a field.
   Motion measured from the opening of katiasmet.com (see .reanimate/fieldview/spec.md); the big flower is left out.
   Photoreal pass: everything you see is real, CC0 from Poly Haven (assets/field/CREDITS.txt): the sky, clouds, hills and far
   field are a 360° photograph; the near field is scanned dry grass and dandelions, lit and moving in the wind. One pastel
   grade over the finished picture ties the photo and the 3D together.
   API (window.FIELD): enterFromWhite() — cut here from the gallery's white-out; stage — 0 clouds, 1 field. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const sec = document.getElementById('field');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (sec) start();

function start(){
  const cv = document.createElement('canvas'); cv.className = 'f-gl'; cv.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); } catch (e) { return; }
  if (!renderer.capabilities.isWebGL2) return;
  sec.prepend(cv);
  renderer.toneMapping = THREE.NoToneMapping;
  const veil = document.createElement('div'); veil.className = 'f-white'; veil.setAttribute('aria-hidden', 'true'); sec.append(veil);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 16/10, .05, 500); camera.rotation.order = 'YXZ';
  const EYE = 1.5; camera.position.set(0, EYE, 0);
  const HAZE = new THREE.Color('#d9dbe2');                           // the photo's own horizon haze (linear after conversion)
  const FAR = new THREE.Color('#9d8fc4');                            // warm haze over the far field, so ground and photo meet softly
  scene.fog = new THREE.FogExp2(HAZE.clone(), .8);
  const U = { uT: { value: 0 }, uDen: { value: .8 }, uMist: { value: 0 }, uHaze: { value: 1 }, uHazeM: { value: 1 }, uWind: { value: reduce ? .25 : 1 } };
  let pending = 0, ready = false; const done1 = () => { if (--pending === 0) ready = true; };
  const tl = new THREE.TextureLoader(), maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (src, srgb = true) => { pending++; const t = tl.load(src, done1, undefined, done1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; };

  // ---- the 360° photograph: only the window the camera can see (150° wide, +90° to −50°), centred on the far hills.
  //      Mist and haze are painted over it here; the ground part gets distance fog as if it were the real ground.
  {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { ...U, uSky: { value: tex('assets/field/sky.jpg') }, uHazeC: { value: HAZE }, uFarC: { value: FAR }, uFogC: { value: scene.fog.color }, uEye: { value: EYE } },
      vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position, 1.); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uSky; uniform vec3 uHazeC, uFarC, uFogC; uniform float uDen, uMist, uHaze, uHazeM, uEye; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float lon = atan(d.x, -d.z), lat = asin(clamp(d.y, -1., 1.)) - radians(1.6);   // photo lifted so its hills sit on our field's edge
          vec2 uv = vec2(.5 + lon/radians(150.), 1. - (radians(90.) - lat)/radians(140.));
          vec3 c = texture2D(uSky, clamp(uv, vec2(.001), vec2(.999))).rgb;
          float h = d.y;
          if (h < 0.){ float D = uEye/max(-h, .002); c = mix(c, uFogC, 1. - exp(-pow(D*uDen, 2.))); }   // the photo's ground, fogged by its distance
          c = mix(c, mix(uFarC, uHazeC, uHazeM), (.35 + .55*uHazeM)*smoothstep(.07, .0, h - .004)*step(-.02, h));                            // the far hills wait in the haze
          c = mix(c, mix(uFarC, uHazeC, uHaze), exp(-max(h, 0.)*mix(40., 6., uHaze))*(.2 + .65*uHaze));                    // the haze band on the horizon
          c = mix(c, uHazeC, uMist*(1. - smoothstep(.75, 1., h)));                                            // through the cloud bank
          gl_FragColor = vec4(c, 1.); }` });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 64, 32), m); dome.renderOrder = -1; dome.frustumCulled = false; scene.add(dome);
  }

  { // warm ground under the grass, so the gaps read as depth, not sky
    const gm = new THREE.MeshStandardMaterial({ color: '#8a78b8', roughness: 1 });
    const gp = new THREE.Mesh(new THREE.CircleGeometry(380, 64), gm); gp.rotation.x = -Math.PI/2; scene.add(gp); }
  // ---- light, matched to the photo: soft overcast sky, a low warm sun from behind the camera on the right
  scene.add(new THREE.HemisphereLight('#ece4f8', '#7d6a9a', 2.1));
  const sun = new THREE.DirectionalLight('#fff0dc', 2.4); sun.position.set(6, 7, 9); scene.add(sun);

  const petalScene = new THREE.Scene();   // drawn after the grade: plumes, flowers, petals
  // ---- wind, shared by every plant: bends the top of each clump, phase from its place in the field
  const windify = (mat, H) => { mat.onBeforeCompile = sh => {
    sh.uniforms.uT = U.uT; sh.uniforms.uWind = U.uWind;
    sh.vertexShader = 'uniform float uT, uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 wp = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
      float hk = max(position.y, 0.)/${H.toFixed(3)}, gust = .5 + .5*sin(uT*.45 + wp.x*.05);
      float w = uWind*(sin(uT*1.3 + wp.x*.4 + wp.y*.3)*.55 + sin(uT*2.7 + wp.x*1.3 - wp.y*.9)*.2 + .25)*(.6 + .6*gust);
      transformed.x += w*hk*hk*${(H*.16).toFixed(4)}; transformed.z += w*hk*hk*${(H*.05).toFixed(4)};`); }; };

  // ---- scatter: instances over the ground in front of the camera, denser near, shrinking away at the far edge
  const rnd = (a, b) => a + Math.random()*(b - a);
  function scatter(geos, n, zMin, zMax, sMin, sMax, mat){
    const per = Math.ceil(n/geos.length), o = new THREE.Object3D();
    geos.forEach(g => {
      const im = new THREE.InstancedMesh(g, mat, per);
      for (let k = 0; k < per; k++){
        const z = -(zMin + Math.pow(Math.random(), 1.35)*(zMax - zMin)), half = -z*.8 + 1.5;   // just past the screen edges
        const edge = 1 - Math.max(0, (-z - (zMax - zMax*.2))/(zMax*.2))*.85;
        o.position.set(rnd(-half, half), -.02, z); o.rotation.set(rnd(-.08, .08), rnd(0, Math.PI*2), rnd(-.08, .08));
        const sc = rnd(sMin, sMax)*edge; o.scale.set(sc*1.45, sc, sc*1.45); o.updateMatrix(); im.setMatrixAt(k, o.matrix);
      }
      im.computeBoundingSphere(); im.boundingSphere.radius += 1;   // skipped entirely while the camera looks at the sky
      scene.add(im);
    });
  }
  const gl = new GLTFLoader();
  pending++;
  gl.load('assets/field/grass/grass_medium_02.gltf', g => {
    const geos = []; g.scene.traverse(o => { if (o.isMesh) geos.push(o.geometry); });
    const mat = new THREE.MeshStandardMaterial({ map: tex('assets/field/grass/dry_diff.jpg'), alphaMap: tex('assets/field/grass/alpha.jpg', false),
      normalMap: tex('assets/field/grass/nor.jpg', false), alphaTest: .45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .85, color: '#fff2ec', emissive: new THREE.Color('#3a2a5a'), emissiveIntensity: .35 });
    windify(mat, .4);
    // level of detail: all five clump shapes up close, only the two lightest further out, the lightest one far away
    const byTris = [...geos].sort((a, b) => a.index.count - b.index.count);
    scatter(geos, 2000, .5, 5, 1.9, 2.8, mat);                    // near: every blade readable
    scatter(byTris.slice(0, 2), 2400, 5, 14, 1.9, 2.8, mat);      // middle
    scatter(byTris.slice(0, 1), 1000, 12, 70, 2.6, 3.6, mat);     // far ring: the field runs on into the haze
    { const im = new THREE.InstancedMesh(byTris[0], mat, 260), o = new THREE.Object3D(), ry = Math.atan2(-FR.x, -FR.z);   // grass round the four friends' feet
      for (let k = 0; k < 260; k++){ const u = rnd(-4.2, 4.2), v = rnd(-.6, 1.6);
        o.position.set(FR.x + Math.cos(ry)*u + Math.sin(ry)*v, -.02, FR.z - Math.sin(ry)*u + Math.cos(ry)*v);
        o.rotation.set(0, rnd(0, 6.28), 0); const sc = rnd(1.6, 2.4); o.scale.set(sc*1.45, sc, sc*1.45); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }
      im.computeBoundingSphere(); im.boundingSphere.radius += 1; scene.add(im); }
    { const im = new THREE.InstancedMesh(byTris[0], mat, 520), o = new THREE.Object3D(), ry = Math.atan2(-FR.x, -FR.z);   // a thick band just in front of the feet, trunk tip and tree base
      const spots = [[-2.45, -1.4], [-.75, .25], [.85, 1.2], [2.0, 2.4]];   // [from, to] metres along the picture: back legs, front legs, trunk tip, tree trunk
      for (let k = 0; k < 520; k++){ const sp = spots[k % 4], u = rnd(sp[0] - .35, sp[1] + .35), v = rnd(.05, .9);
        o.position.set(FR.x + Math.cos(ry)*u + Math.sin(ry)*v, -.02, FR.z - Math.sin(ry)*u + Math.cos(ry)*v);
        o.rotation.set(rnd(-.08, .08), rnd(0, 6.28), rnd(-.08, .08)); const sc = rnd(2.2, 3.1); o.scale.set(sc*1.6, sc, sc*1.6); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }
      im.computeBoundingSphere(); im.boundingSphere.radius += 1; scene.add(im); }
    done1();
  }, undefined, done1);

  const FOGF = /* glsl */`uniform float uDen; vec3 haze(vec3 c, float d){ return mix(c, vec3(.94, .92, .99), 1. - exp(-pow(d*uDen, 2.))); }`;
  const sprite = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return new THREE.CanvasTexture(c); };
  // ---- Thuenpa Puenzhi, the Four Harmonious Friends: elephant, monkey on its back, hare on the monkey, bird on top, beside a
  //      blossoming tree. One photoreal picture (PixVerse, generated for this site) on a green screen, keyed out here and stood
  //      far out in the field: at 38 m the camera barely moves, so a flat picture reads as a real group. Same haze and grade as the field.
  const FR = { x: -9, z: -38, w: 5.97, h: 8, foot: 205/1200 };     // picture is 896×1200 px; feet stand 205 px above its bottom edge
  {
    const ft = tex('assets/field/friends/four-friends.jpg');
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      uniforms: { uMap: { value: ft }, uMove: { value: reduce ? 0 : 1 }, uT: U.uT, uWind: U.uWind, uDen: U.uDen, uFogC: { value: scene.fog.color } },
      vertexShader: /* glsl */`varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`uniform sampler2D uMap; uniform float uT, uWind, uDen; uniform vec3 uFogC; varying vec2 vUv; varying float vD;
        uniform float uMove;
        float blob(vec2 p, vec2 c, vec2 r){ return 1. - smoothstep(.45, 1., length((p - c)/r)); }
        float k1(float t, float every){ float k = fract(t/every); return k > .88 ? sin((k - .88)/.12*3.14159) : 0.; }   // one quick move every few seconds
        void main(){
          vec2 uv = vUv;
          float canopy = max(smoothstep(.66, .78, uv.x)*smoothstep(.45, .75, uv.y), smoothstep(.78, .9, uv.y));   // only the blossom, never the animals
          uv.x += canopy*uWind*(sin(uT*1.3 + uv.y*9.)*.0012 + sin(uT*2.7 + uv.x*23.)*.0005);                       // it stirs in the same wind as the grass
          // small signs of life, each one a soft area of the picture nudged (places measured on the 896×1200 picture)
          float t = uT*uMove, ani = step(uv.x, .64);                                                             // the animals, not the tree
          uv.y -= ani*(uv.y - .17)*sin(t*1.05)*.0035;                                                            // the elephant breathes; the whole stack rises with it
          float trunk = blob(uv, vec2(.67, .29), vec2(.05, .13))*smoothstep(.40, .2, uv.y);                      // trunk swings from its root
          uv.x -= trunk*(sin(t*.7)*.012 + sin(t*1.9)*.003);
          float ear = blob(uv, vec2(.505, .45), vec2(.055, .07));                                                // ear flaps now and then
          uv.x -= ear*pow(max(0., sin(t*.9)), 8.)*.012;
          uv.x -= blob(uv, vec2(.413, .63), vec2(.04, .035))*sin(t*.37)*smoothstep(.2, .9, sin(t*.37))*.006;    // monkey glances round
          float hop = k1(t, 4.3);                                                                                // the bird hops on the hare's back
          uv.y -= blob(uv, vec2(.35, .715), vec2(.055, .045))*hop*.012;
          uv.x -= blob(uv, vec2(.407, .725), vec2(.02, .03))*k1(t + 2.1, 3.1)*.006;                              // the hare's ears twitch
          float top = smoothstep(.47, .55, vUv.y)*(1. - smoothstep(.44, .5, vUv.x));                            // monkey, hare and bird: small, so they get less haze and softening
          vec3 c = texture2D(uMap, uv, 1. - top).rgb;                                                                 // a touch softer, like the rest of the far field
          float k = c.g - max(c.r, c.b), a = 1. - smoothstep(.06, .4, k);                                          // green screen out, soft edge
          float k2 = 0.; for (int i = 0; i < 6; i++){ float an = float(i)*1.047; vec3 n = texture2D(uMap, uv + vec2(cos(an), sin(an))*.004, 1.).rgb; k2 += smoothstep(.06, .4, n.g - max(n.r, n.b)); }
          float rim = clamp(k2/6., 0., 1.);                                                                     // near the edge of the cut-out
          a *= 1. - rim*.35*(1. - .7*top);                                                                                     // the edge thins out instead of stopping hard
          a *= smoothstep(1., .9, uv.x);                                                                         // the tree's cut-off right edge fades
          if (a < .02) discard;
          c.g = min(c.g, max(c.r, c.b)*1.04 + .02);                                                             // no green fringe
          float l = dot(c, vec3(.299, .587, .114));
          c = mix(vec3(l), c, mix(.78, 1., top));                                                                              // distance takes some colour out
          c = mix(c, vec3(.5), mix(.18, .0, top));
          c = mix(c, c*c*(3. - 2.*c), top*.35);                                                               // a little extra contrast so their shapes read                                                                             // and some contrast
          c = mix(c, uFogC, rim*.55*(1. - .6*top));                                                                            // light wrap: the hazy sky bleeds round the edges
          c = mix(c, uFogC, (mix(.22, .07, top) + .78*(1. - exp(-pow(vD*uDen, 2.))))*(1. - .4*top));                                            // air between us and them, plus the field's haze
          gl_FragColor = vec4(c, a); }` });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(FR.w, FR.h), m);
    plane.position.set(FR.x, FR.h*(.5 - FR.foot) - .28, FR.z);       // feet sunk into the ground: the ground hides their soles, the grass the rest
    plane.rotation.y = Math.atan2(-FR.x, -FR.z);                       // square to the camera
    plane.renderOrder = 1; scene.add(plane);
    // contact shadows: soft dark pools on the ground under the elephant and the tree trunk
    const sh = sprite(128, 128, (x, w) => { const g = x.createRadialGradient(w/2, w/2, 0, w/2, w/2, w/2); g.addColorStop(0, 'rgba(40,24,60,.55)'); g.addColorStop(1, 'rgba(40,24,60,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
    const shm = new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, fog: true });
    const side = new THREE.Vector3(Math.cos(plane.rotation.y), 0, -Math.sin(plane.rotation.y));   // along the picture, left to right
    [[-.85, 4.2, 1.6], [2.2, 1.6, 1.1]].forEach(([u, w, d]) => {       // [metres from the picture's centre, width, depth]
      const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shm); q.rotation.x = -Math.PI/2; q.rotation.z = plane.rotation.y;
      q.position.set(FR.x + side.x*u, .02, FR.z + side.z*u + .25); q.renderOrder = 0; scene.add(q); });
  }
  // blossom drifting off the tree: a few petals at a time, carried by the same wind as the grass
  const NTP = reduce ? 0 : 36;
  if (NTP){
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(NTP*4); for (let k = 0; k < NTP; k++) a.set([rnd(-1.6, 1.6), rnd(3, 6), rnd(-.8, .8), Math.random()], k*4);
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = NTP;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.uT, uDen: U.uDen, uWind: U.uWind, uO: { value: new THREE.Vector3(FR.x + 1.4, 0, FR.z + .3) } },
      vertexShader: /* glsl */`uniform float uT, uWind; uniform vec3 uO; attribute vec4 iA; varying vec2 vUv; varying float vD, vK;
        void main(){
          float life = 7. + iA.w*4., k = fract(uT/life + iA.w); vK = k;          // each petal: leaves the canopy, falls and drifts, then starts again
          vec3 c = uO + vec3(iA.x + k*(4.5 + 2.*iA.w)*(.5 + .5*uWind) + sin(uT*1.7 + iA.w*9.)*.25, iA.y*(1. - k) + .1, iA.z + sin(uT*.9 + iA.w*5.)*.4);
          vec4 mv = viewMatrix*vec4(c, 1.); float ph = uT*3. + iA.w*20.;
          vec2 q = position.xy*.16; q = mat2(cos(ph), sin(ph), -sin(ph), cos(ph))*q; q.y *= .45 + .55*abs(sin(ph*.7));
          mv.xy += q; vUv = position.xy + .5; vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`${FOGF} varying vec2 vUv; varying float vD, vK;
        void main(){ float d = length((vUv - .5)*vec2(1.3, 1.)); if (d > .5) discard;
          gl_FragColor = vec4(haze(vec3(1., .86, .93), vD), smoothstep(.5, .3, d)*smoothstep(0., .08, vK)*(1. - smoothstep(.85, 1., vK))); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; petalScene.add(mesh);
  }
  // ---- petals: falling all the time, tumbling, from the clouds down to the grass
  const NPT = reduce ? 0 : 40;
  if (NPT){
    const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const x = c2.getContext('2d');
    const gr = x.createRadialGradient(28, 38, 2, 32, 32, 32); gr.addColorStop(0, '#c6a6f6'); gr.addColorStop(.6, '#e2d4fb'); gr.addColorStop(1, 'rgba(225,212,252,0)');
    x.fillStyle = gr; x.beginPath(); x.ellipse(32, 32, 19, 29, .2, 0, Math.PI*2); x.fill();
    const pt = new THREE.CanvasTexture(c2); pt.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(NPT*4), b = new Float32Array(NPT*4);
    for (let k = 0; k < NPT; k++){ a.set([rnd(-14, 14), rnd(0, 30), rnd(-2, -14), rnd(.16, .3)], k*4); b.set([rnd(.5, 1.1), rnd(0, 6.28), rnd(.8, 2.2), rnd(-1, 1)], k*4); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = NPT;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uMap: { value: pt } },
      vertexShader: /* glsl */`uniform float uT; attribute vec4 iA, iB; varying vec2 vUv; varying float vS;
        void main(){
          float t = uT*iB.x, y = mod(iA.y - t*1.1, 36.), ph = iB.y + uT*iB.z;
          vec3 c = vec3(iA.x + sin(ph*.6)*1.4 + uT*.35*iB.w, y, iA.z + cos(ph*.45)*1.2); c.x = mod(c.x + 14., 28.) - 14.;
          vec4 mv = viewMatrix*vec4(c, 1.);
          vec2 q = position.xy*iA.w*2.2; float r = ph; q = mat2(cos(r), sin(r), -sin(r), cos(r))*q; q.y *= .55 + .45*abs(sin(ph*.8));
          mv.xy += q; vUv = position.xy + .5; vS = abs(sin(ph*.8)); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`uniform sampler2D uMap; varying vec2 vUv; varying float vS;
        void main(){ vec4 t = texture2D(uMap, vUv); if (t.a < .03) discard; gl_FragColor = vec4(t.rgb*(.85 + .15*vS), t.a*.95); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; petalScene.add(mesh);   // after the grade, so they keep their colour
  }

  // ---- the fantasy layer: fluffy white plumes and small violet and white flowers. Drawn after the colour grade so they
  //      keep their own colour; they fade into the same lilac haze as the field by their distance.
  const plumeTex = sprite(64, 256, (x, w, h) => {
    x.strokeStyle = 'rgba(222,212,238,.95)'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(w/2, h); x.quadraticCurveTo(w/2 + 3, h*.7, w/2, h*.42); x.stroke();
    for (let i = 0; i < 260; i++){ const t = Math.random(), y = h*(.04 + t*.44), sp = Math.sin(t*Math.PI)*w*.26*(1 - t*.3);
      const cx = w/2 + (Math.random() - .5)*sp*2, r = 3 + Math.random()*4, g = x.createRadialGradient(cx, y, 0, cx, y, r);
      g.addColorStop(0, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, y, r, 0, Math.PI*2); x.fill(); } });
  {
    const NP = 80, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(NP*4);
    for (let k = 0; k < NP; k++){ const z = -(2 + Math.pow(Math.random(), 1.6)*34), half = -z*.9 + 1.5; a.set([rnd(-half, half), z, rnd(.75, 1.25), rnd(-1, 1)], k*4); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = NP;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.uT, uDen: U.uDen, uWind: U.uWind, uMap: { value: plumeTex } },
      vertexShader: /* glsl */`uniform float uT, uWind; attribute vec4 iA; varying vec2 vUv; varying float vD;
        void main(){
          float b = uWind*(sin(uT*1.3 + iA.x*.4 + iA.y*.3)*.55 + sin(uT*2.7 + iA.w)*.2 + .25)*.22;
          vec4 mv = viewMatrix*vec4(iA.x, 0., iA.y, 1.); float H = iA.z;
          vec2 q = vec2(position.x*H*.2, position.y*H); float ang = -(b + iA.w*.22)*position.y; q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang))*q;
          mv.xy += q; vUv = vec2(position.x + .5, position.y); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`${FOGF} uniform sampler2D uMap; varying vec2 vUv; varying float vD;
        void main(){ vec4 t = texture2D(uMap, vUv); if (t.a < .02) discard;
          gl_FragColor = vec4(haze(t.rgb, vD), t.a*.85*(1. - smoothstep(26., 36., vD))); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; petalScene.add(mesh);
  }
  {
    const n = 5200, p = new Float32Array(n*4);
    for (let k = 0; k < n; k++){ const z = -(1.2 + Math.pow(Math.random(), 1.9)*45), half = -z*.95 + 1.5; p.set([rnd(-half, half), rnd(.15, .5), z, Math.random()], k*4); }
    const g = new THREE.BufferGeometry(); const ib = new THREE.InterleavedBuffer(p, 4);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('aR', new THREE.InterleavedBufferAttribute(ib, 1, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.uT, uDen: U.uDen, uWind: U.uWind, uPx: { value: 1 } },
      vertexShader: /* glsl */`uniform float uT, uWind, uPx; attribute float aR; varying float vR, vD;
        void main(){ vec3 q = position.xyz; q.x += uWind*sin(uT*1.3 + q.x*.4 + q.z*.3)*q.y*.12; vR = aR;
          vec4 mv = viewMatrix*vec4(q, 1.); vD = -mv.z; gl_PointSize = uPx*(20. + 16.*vR)/vD; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`${FOGF} varying float vR, vD;
        void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
          vec3 c = vR < .28 ? vec3(1., .97, .97) : mix(vec3(.58, .36, .9), vec3(.8, .64, .98), fract(vR*5.));
          float soft = mix(.02, .25, smoothstep(.8, 3., vD));               // close ones are out of focus
          gl_FragColor = vec4(haze(c, vD), smoothstep(.5, soft, d)*mix(.55, 1., smoothstep(.8, 3., vD))*(1. - smoothstep(32., 45., vD))); }` });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; petalScene.add(pts); U.uPx = m.uniforms.uPx;
  }

  // ---- the finished picture: rendered off screen, then one pastel grade (lilac light) and a soft vignette
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  rt.depthTexture = new THREE.DepthTexture(4, 4); rt.depthTexture.type = THREE.FloatType;   // for depth of field
  const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
    uniforms: { tScene: { value: rt.texture }, tDepth: { value: rt.depthTexture }, uTexel: { value: new THREE.Vector2(1, 1) }, uBlur: { value: 8 }, uMilk: { value: .5 }, uGrade: { value: .9 }, uT: U.uT,
      uLo: { value: new THREE.Vector3(.44, .32, .62) }, uMid: { value: new THREE.Vector3(.7, .55, .87) }, uHi: { value: new THREE.Vector3(.96, .94, 1.) } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tScene, tDepth; uniform vec2 uTexel; uniform float uBlur, uMilk, uGrade, uT; uniform vec3 uLo, uMid, uHi; varying vec2 vUv;
      vec3 toSRGB(vec3 c){ c = max(c, 0.); return mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
      void main(){
        // depth of field: grass under 3 m goes soft (strongest at 0.8 m), the middle field stays sharp, the far distance softens a little
        float zb = texture2D(tDepth, vUv).r, dist = (2.*.05*500.)/(500. + .05 - (2.*zb - 1.)*(500. - .05));
        float coc = smoothstep(3., .8, dist) + .22*smoothstep(30., 140., dist);
        vec3 acc = texture2D(tScene, vUv).rgb;
        if (coc > .02){ float n = 1.; for (int i = 1; i < 18; i++){ float fi = float(i), r = sqrt(fi/17.)*coc*uBlur, a = fi*2.39996;
            acc += texture2D(tScene, vUv + vec2(cos(a), sin(a))*r*uTexel).rgb; n += 1.; } acc /= n; }
        vec3 c = toSRGB(acc);
        float l = smoothstep(.08, .92, dot(c, vec3(.299, .587, .114)));
        vec3 ramp = l < .6 ? mix(uLo, uMid, l/.6) : mix(uMid, uHi, (l - .6)/.4);
        float blue = smoothstep(.0, .12, c.b - c.r);                                  // the photo's blue sky
        ramp = mix(ramp, mix(vec3(.86, .8, .97), uHi, smoothstep(.3, .9, l)), blue);    // becomes a lilac sky
        c = mix(c, ramp, uGrade);
        c = mix(c, uHi, uMilk*.45);
        vec2 q = vUv - .5; c *= 1. - .16*dot(q, q)*2.;
        c += (h(vUv*913. + fract(uT)*37.) - .5)*.012;
        gl_FragColor = vec4(c, 1.); }` }));
  const postScene = new THREE.Scene(); postScene.add(post); const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const PU = post.material.uniforms;

  // ---- the move: pitch from looking up into the clouds (+60°) down past the field (−23°, ~2.2 s), then back up to −6°
  //      as the hills come in from the top. Timed, not scrubbed. Keyframes read off the reference frame by frame
  //      (title travel 0.24–0.88 s, horizon line 2.04–3.12 s; spec.md), interpolated monotonically (Fritsch–Carlson).
  //      Changed on request: no dip below the final view and back up; one continuous downward tilt that settles at −6°.
  const KT = [0, .24, .32, .88, 1.5, 1.85, 2.2, 2.6, 3.0, 3.4, 3.8],
        KP = [60, 60, 58, 36.8, 14, 4.5, -1.5, -4.6, -5.7, -6, -6];
  const slopes = (() => { const n = KT.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((KP[i + 1] - KP[i])/(KT[i + 1] - KT[i]));
    m.push(0); for (let i = 1; i < n - 1; i++){ const h0 = KT[i] - KT[i - 1], h1 = KT[i + 1] - KT[i];
      m.push(d[i - 1]*d[i] <= 0 ? 0 : 3*(h0 + h1)/((2*h1 + h0)/d[i - 1] + (h1 + 2*h0)/d[i])); } m.push(0);
    return m; })();
  const pitchAt = tt => { tt = Math.max(0, Math.min(KT[KT.length - 1], tt)); let i = 0; while (i < KT.length - 2 && tt > KT[i + 1]) i++;
    const h = KT[i + 1] - KT[i], t = (tt - KT[i])/h, t2 = t*t, t3 = t2*t;
    return ((2*t3 - 3*t2 + 1)*KP[i] + (t3 - 2*t2 + t)*h*slopes[i] + (-2*t3 + 3*t2)*KP[i + 1] + (t3 - t2)*h*slopes[i + 1])*Math.PI/180; };
  const DELAY = .24, DUR = 2.36, TOTAL = KT[KT.length - 1];
  const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a)/(b - a))); return x*x*(3 - 2*x); };
  let goal = 0, tau = 0, veilA = 0, veilT = 0;   // tau: seconds into the move (0 = clouds, TOTAL = field)
  const look = [0, 0], lookT = [0, 0];
  addEventListener('pointermove', e => { lookT[0] = e.clientX/innerWidth - .5; lookT[1] = e.clientY/innerHeight - .5; }, { passive: true });

  const API = window.FIELD = {
    get stage(){ return goal; },
    set(g){ goal = g ? 1 : 0; if (reduce){ tau = goal ? TOTAL : 0; veilA = .85; veilT = 0; } },   // reduced motion: no tilt, a short fade instead
    enterFromWhite(){
      goal = 0; tau = 0; veilA = 1; veilT = 0; veil.style.opacity = '1';
      if (typeof deckOn !== 'undefined' && deckOn && typeof FI !== 'undefined'){ target = FI; pos = FI; departed = true; render(); }
    },
  };

  // ---- input on wide screens: this screen owns a swipe down at the clouds (tilt to the field) and a swipe up at the field
  const FIx = () => typeof FI !== 'undefined' ? FI : 3;
  const atF = () => typeof deckOn !== 'undefined' && deckOn && typeof done !== 'undefined' && done && !(typeof ovOn !== 'undefined' && ovOn)
                    && Math.round(target) === FIx() && Math.abs(pos - FIx()) < .03;
  let mode = '', lastT = 0, lastDy = 0;
  API.wants = dy => atF() && (dy > 0 || goal === 1);
  addEventListener('wheel', e => {
    if (!atF()) return;
    const now = performance.now(), dy = e.deltaMode === 1 ? e.deltaY*33 : e.deltaY;
    const fresh = now - lastT > 160 || (dy && Math.sign(dy) !== Math.sign(lastDy)) || Math.abs(dy) > 1.6*Math.abs(lastDy) + 4;
    lastT = now; if (dy) lastDy = dy; if (fresh) mode = '';
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (mode === 'eat') return eat(); if (mode === 'pass') return;
    if (Math.abs(dy) < 2) return eat();
    if (dy > 0){ eat(); mode = 'eat'; if (goal === 0) API.set(1); return; }   // the last screen: further down does nothing
    if (goal === 1){ eat(); mode = 'eat'; API.set(0); return; }
    if (window.GALLERY) window.GALLERY.doorOpen = false;                          // back to the gallery: its door closes behind you
    mode = 'pass';
  }, { passive: false, capture: true });
  addEventListener('keydown', e => {
    if (!atF() || e.shiftKey) return;
    const dn = ['ArrowDown', 'PageDown', ' ', 'ArrowRight'].includes(e.key), up = ['ArrowUp', 'PageUp', 'ArrowLeft'].includes(e.key);
    if (dn || (up && goal === 1)){ e.preventDefault(); e.stopImmediatePropagation(); API.set(dn ? 1 : 0); return; }
    if (up && window.GALLERY) window.GALLERY.doorOpen = false;
  }, { capture: true });

  // phones: the screen tilts down by itself once it is fully in view
  if ((typeof deckOn === 'undefined' || !deckOn) && !window.FIELD_HARNESS){
    let tm = 0; new IntersectionObserver(es => es.forEach(en => { clearTimeout(tm);
      if (en.intersectionRatio > .85) tm = setTimeout(() => API.set(1), 600); else if (en.intersectionRatio < .2) API.set(0); }), { threshold: [.2, .85] }).observe(sec);
  }

  // ---- size and draw
  let size = [0, 0], shown = false, compiled = false; const clock = new THREE.Clock();
  // safety net for slower computers: if the field runs under ~50 fps for 2 s, draw it at a lower resolution (never goes back up)
  let dprCap = 1.25, slowT = 0, slowN = 0;
  function resize(){ const w = sec.clientWidth, h = sec.clientHeight; if (!w || !h) return; size = [w, h];
    const dpr = Math.min(devicePixelRatio || 1, dprCap); renderer.setPixelRatio(dpr); if (U.uPx) U.uPx.value = dpr*h/900; renderer.setSize(w, h, false); rt.setSize(Math.round(w*dpr), Math.round(h*dpr)); PU.uTexel.value.set(1/(w*dpr), 1/(h*dpr)); PU.uBlur.value = 9*h*dpr/900;
    camera.aspect = w/h; camera.fov = w/h < 1.2 ? 62 : 50; camera.updateProjectionMatrix(); }
  renderer.setAnimationLoop(() => {
    const raw = clock.getDelta(), dt = Math.min(raw, .05), t = clock.elapsedTime;
    if (ready && !compiled){ compiled = true; renderer.compile(scene, camera); renderer.compile(petalScene, camera); }   // prepare every shader now, not mid-tilt
    const deck = typeof deckOn !== 'undefined' && deckOn;
    if (!sec.offsetParent && !deck) return;
    const near = !deck || (typeof pos !== 'undefined' && Math.abs(pos - FIx()) < .98);   // not while the gallery fills the screen: it would draw unseen and halve the gallery's frame rate
    if (shown && (!near || window.FROZEN)) return;                    // first finished frame always drawn, so the Figma view shows the screen
    if (sec.clientWidth !== size[0] || sec.clientHeight !== size[1]) resize();
    tau += (goal ? 1 : -1)*dt; tau = Math.max(0, Math.min(TOTAL, tau));
    const u = (tau - DELAY)/DUR;                                       // fog and mist are keyed to the measured 2.36 s descent
    look[0] += (lookT[0] - look[0])*(1 - Math.exp(-dt*2.5)); look[1] += (lookT[1] - look[1])*(1 - Math.exp(-dt*2.5));
    camera.rotation.x = pitchAt(tau) - look[1]*.035; camera.rotation.y = -look[0]*.06;
    const arrive = 1 - ss(.3, 3.4, tau);                              // 1 up in the clouds, 0 standing in the field
    camera.position.set(
      Math.sin(t*.07)*.4 + look[0]*.45,                               // slow sideways drift + mouse parallax
      EYE + 2.6*arrive + Math.sin(t*.5)*.015 - look[1]*.15,           // comes down out of the sky onto eye level
      2.4*arrive + Math.sin(t*.11)*.3);                               // glides forward into the field, then breathes back and forth
    U.uT.value = t;
    const settled = goal === 1 && tau > TOTAL - .15;                    // project cards wait until the camera has come to rest on the field
    if (settled !== sec.classList.contains('settled')) sec.classList.toggle('settled', settled);
    const den = Math.exp(Math.log(.8) + (Math.log(.0115) - Math.log(.8))*ss(.4, 1, u));   // the mist clears near to far: the field comes up out of it
    U.uDen.value = den; scene.fog.density = den; scene.fog.color.copy(HAZE).lerp(FAR, ss(.55, 1, u));
    U.uMist.value = ss(.18, .32, u)*(1 - ss(.55, .8, u));               // looking through the cloud bank
    U.uHaze.value = 1 - .7*ss(.5, 1, u);
    U.uHazeM.value = 1 - ss(2.35, 2.75, tau);                          // the far haze lifts and the hills show
    PU.uMilk.value = .3 + .34*(1 - ss(2.0, 2.8, tau));                  // a milky veil that lifts as the hills show
    if (veilA > 0){ veilT += dt; const k = Math.min(1, veilT/(reduce ? .45 : 1.4)); const o = veilA*Math.pow(1 - k, 3);
      veil.style.opacity = o.toFixed(3); if (k >= 1){ veilA = 0; veil.style.opacity = '0'; } }
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
    renderer.autoClear = false; renderer.render(petalScene, camera); renderer.autoClear = true;
    if (ready) shown = true;
    if (shown && dprCap > .75 && !document.hidden && raw < .25){ slowT += raw; slowN++;
      if (slowT > 2){ if (slowT/slowN > 1/50){ dprCap = Math.max(.75, dprCap - .25); size = [0, 0]; } slowT = 0; slowN = 0; } }
  });
  resize(); addEventListener('resize', resize);
}
