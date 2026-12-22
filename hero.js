// First scene. It borrows the story's one bottle and one renderer: the bottle is dressed in its hero look, drawn, then handed back.
// The story resets every part it moves on each frame, so nothing needs saving here.
import * as THREE from 'three';

export function createHero({ renderer, story, bottle, parts, lightU, studio, pmrem, lathe, octagon, lite }) {
  const state = window.__hero;   // t (scroll 0..1), mouse and drag, written by the page script
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  scene.environment = pmrem.fromScene(studio(true), 0.02).texture;

  /* ---------- hero look ---------- */
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d62a52'),
    emissive: new THREE.Color('#14000a'),
    transmission: 1, thickness: 2.0, ior: 1.33,
    roughness: 0.02, metalness: 0,
    attenuationColor: new THREE.Color('#a01840'), attenuationDistance: 6,
    envMapIntensity: 0.9, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0,
  });

  // Light passing through the liquid: it glows where the path through it is short (side facets, near the
  // floor) and stays deep in the thick middle. The glow takes the liquid's own colour, so swatches still work.
  liquidMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = position;');
    sh.uniforms.uLight = lightU.uLight; sh.uniforms.uShade = lightU.uShade;
    sh.fragmentShader = 'varying vec3 vP;\nuniform vec3 uLight; uniform float uShade;\n' + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + 0.06 * vec3(sin(vP.y * 3.0 + vP.x * 1.5), sin(vP.x * 2.5 - vP.z * 2.0), sin(vP.z * 3.5 + vP.y * 2.0)));   // rippled surface`).replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
      #ifdef USE_CLEARCOAT
      clearcoatNormal = normal;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
      outgoingLight *= mix(0.55, 1.05, smoothstep(0.55, 0.95, facing));
      outgoingLight *= mix(1.0, 0.8, (1.0 - smoothstep(-2.4, -0.9, vP.x)) * smoothstep(0.4, 2.4, vP.y));   // left side was reading pale pink: soft fade (a hard-edged box here left a dark patch)
      float lam = dot(normalize(normal), normalize(uLight));
      outgoingLight *= mix(1.0 - 0.6 * uShade, 1.0, smoothstep(-0.35, 0.8, lam));
      float side = smoothstep(1.5, 2.55, abs(vP.x));                       // thin edges of the block
      float low = 1.0 - smoothstep(0.1, 2.4, vP.y);                        // light coming up through the base
      float mid = smoothstep(0.4, 2.2, vP.y) * (1.0 - smoothstep(3.0, 5.6, vP.y));
      float glow = side * (0.15 + 0.85 * mid) * (vP.x > 0.0 ? 0.6 : 0.0) + low * 0.16;
      outgoingLight += diffuseColor.rgb * glow;
      outgoingLight *= vec3(0.96, 0.9, 1.02);                              // slightly deeper, less brown
      #include <opaque_fragment>`);
  };
  const meniscusMat = new THREE.MeshPhysicalMaterial({
    color: 0x000000, transparent: true, blending: THREE.AdditiveBlending,
    roughness: 0.02, metalness: 0, envMapIntensity: 1.8, depthWrite: false,
  });

  const metalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f0c85a'), metalness: 1, roughness: 0.2,
    clearcoat: 0.4, clearcoatRoughness: 0.08, envMapIntensity: 2.3,
    emissive: new THREE.Color('#8a6418'), emissiveIntensity: 0.8,
  });

  const octGeo = new THREE.ShapeGeometry(octagon(4.7, 1.8, 0.45));
  const collarGeo = lathe([[0.0, 0.0], [0.70, 0.0], [0.74, 0.05], [0.74, 1.25], [0.70, 1.30], [0.0, 1.30], ]);
  const planes = [];
  {
    const side = (w, d, c) => [[1,0,w/2],[-1,0,w/2],[0,1,d/2],[0,-1,d/2],
      ...[[1,1],[-1,1],[1,-1],[-1,-1]].map(([a,b]) => [a*Math.SQRT1_2, b*Math.SQRT1_2, (w/2+d/2-c)*Math.SQRT1_2])];
    const lo = side(5.10, 2.5, 0.70), hi = side(6.00, 3.4, 0.85);
    hi.forEach(([x, z, o]) => planes.push(new THREE.Vector4(x, 0, z, o)));
    hi.forEach(([x, z, o], i) => {                       // bottom chamfers
      const run = o - lo[i][2], n = new THREE.Vector3(x * 0.42, -run, z * 0.42).normalize();
      planes.push(new THREE.Vector4(n.x, n.y, n.z, n.dot(new THREE.Vector3(x * o, 0.42, z * o))));
    });
    planes.push(new THREE.Vector4(0, -1, 0, 0), new THREE.Vector4(0, 1, 0, parts.BASE_H));
  }
  const baseMat = new THREE.ShaderMaterial({
    uniforms: { uP: { value: planes }, uLiquid: { value: liquidMat.color } },
    vertexShader: parts.base.material.vertexShader, fragmentShader: parts.baseShader,
  });
  const storyCap = parts.cap.material, capShader = storyCap.fragmentShader.replace(/ {6}float t = cyl[\s\S]*?(?= {6}if \(p\.z > 0\.0 && length)/, `      float t = cyl(o, d, 0.50, 0.12, 1.30), u = cyl(o, d, 0.74, -1.18, 0.12);
      if (u > 0.0 && (t < 0.0 || u < t)) t = u;
      if (t < 0.0) return -1.0;
      vec3 p = o + d * t, n = normalize(vec3(p.x, 0.0, p.z));
      float az = atan(reflect(d, n).x, reflect(d, n).z);
      col = uGold * (0.45 + 0.9 * smoothstep(-0.2, 1.0, sin(az * 2.0 + 1.0))) + 0.5 * pow(max(sin(az * 2.0 + 1.0), 0.0), 12.0);
`);
  const capMat = new THREE.ShaderMaterial({
    uniforms: { uP: storyCap.uniforms.uP, uLiquid: { value: liquidMat.color }, uGold: { value: metalMat.color }, uAway: { value: new THREE.Vector3() } },
    vertexShader: storyCap.vertexShader, fragmentShader: capShader,
  });
  const edgeShader = `
      uniform vec3 uColor, uDark; uniform float uPower, uStrength, uBottom, uClip, uSide, uK;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        if (vY < uClip) discard;
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        float f = 1.0 - abs(dot(n, normalize(vV)));
        float dark = smoothstep(-0.7, 0.5, dot(n, uDark));   // 0 = lit side (top left), 1 = shadow side (bottom right)
        float a = uStrength * pow(f, uPower) * mix(0.3, 1.0, dark);
        a += uBottom * (1.0 - smoothstep(0.0, 0.5, vY));
        a += uSide * smoothstep(0.25, 0.85, dot(n, uDark));
        gl_FragColor = vec4(uColor, clamp(a * uK, 0.0, 0.9));
      }`;
  const edgeMat = mesh => { const m = mesh.material.clone(); m.uniforms.uSide = lightU.uShade; m.uniforms.uDark = lightU.uDark; m.fragmentShader = edgeShader; return m; };

  // [mesh, hero material, hero shape (when it differs)]
  const outfit = [[parts.liquid, liquidMat], [parts.surf, meniscusMat, octGeo], [parts.collar, metalMat, collarGeo], [parts.pump, metalMat],
    [parts.base, baseMat], [parts.cap, capMat], [parts.shadeOuter, edgeMat(parts.shadeOuter)], [parts.shadeInner, edgeMat(parts.shadeInner)]]
    .map(([mesh, mat, geo]) => ({ mesh, mat, geo: geo || mesh.geometry, mat0: mesh.material, geo0: mesh.geometry }));

  const shadow = parts.shadow.clone(); shadow.material = parts.shadow.material.clone(); shadow.position.set(0, -.01, 0); scene.add(shadow);

  let turn = 0, dirty = true;   // dirty: the still picture used on slow devices needs a fresh draw
  function dress() {
    for (const o of outfit) { o.mesh.material = o.mat; o.mesh.geometry = o.geo; }
    scene.add(bottle);
    bottle.visible = true; bottle.position.set(0, 0, 0); bottle.rotation.set(0, turn, 0); bottle.scale.setScalar(1);
    parts.head.visible = parts.cap.visible = parts.liquid.visible = parts.surf.visible = true; parts.walls.visible = false;
    parts.head.position.y = parts.head.rotation.y = parts.cap.rotation.y = 0;
    parts.tube.morphTargetInfluences[0] = 0;
    parts.cap.position.y = parts.capY;
    parts.pump.position.y = parts.pumpY; parts.nozzle.position.y = parts.nozzleY;
    parts.surf.position.y = parts.surfY; parts.surf.scale.setScalar(1);
    parts.gloss.material.envMapIntensity = 2;
  }
  function undress() {
    for (const o of outfit) { o.mesh.material = o.mat0; o.mesh.geometry = o.geo0; }
    parts.walls.visible = true;
    story.add(bottle);
  }

  /* ---------- painted paper with the big AURA, behind the glass ---------- */
  {
    const bg = document.createElement('canvas'); bg.width = 1920; bg.height = 1280;
    const c = bg.getContext('2d'), W = bg.width, H = bg.height, tex = new THREE.CanvasTexture(bg), paper = new Image();
    tex.colorSpace = THREE.SRGBColorSpace;
    const draw = () => {
      const g = c.createRadialGradient(W / 2, H * .45, 20, W / 2, H / 2, W * .7);
      g.addColorStop(0, '#fbf5ee'); g.addColorStop(.6, '#f4ece3'); g.addColorStop(1, '#e8d9cc');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      if (paper.naturalWidth) { const k = Math.max(W / paper.naturalWidth, H / paper.naturalHeight), w = paper.naturalWidth * k, h = paper.naturalHeight * k; c.globalAlpha = .5; c.drawImage(paper, (W - w) / 2, (H - h) / 2, w, h); c.globalAlpha = 1; }
      const portrait = innerWidth < innerHeight * 1.05;
      c.save(); c.scale(W / innerWidth, H / innerHeight);
      c.fillStyle = '#720e28'; c.textBaseline = 'middle'; c.textAlign = 'center';
      c.font = '100px Marcellus, Georgia, serif';
      const size = Math.min(innerHeight * .38, innerWidth * (portrait ? .82 : .59) / c.measureText('AURA').width * 100);
      c.font = size + 'px Marcellus, Georgia, serif';
      if (portrait) c.fillText('AURA', innerWidth * .5, innerHeight * .49);
      else { c.fillText('AU', innerWidth * .222, innerHeight * .48); c.fillText('RA', innerWidth * .778, innerHeight * .48); }
      c.restore(); tex.needsUpdate = dirty = true;
    };
    draw(); addEventListener('resize', draw);
    paper.onload = draw; paper.src = 'images/hero-paper.webp';
    // the font sheet loads in the background: repaint once Marcellus is really there
    const font = () => document.fonts.load('100px Marcellus').then(f => { if (f.length) draw(); });
    font(); document.querySelectorAll('link[rel=stylesheet]').forEach(l => l.addEventListener('load', font));
    scene.background = tex;
  }

  /* ---------- camera: fixed framing, one slow orbit ---------- */
  const target = new THREE.Vector3(0, 6, 0), orbit = new THREE.Spherical().setFromVector3(new THREE.Vector3(2, 3, 35)); state.orbit = orbit;   // state.orbit: for testing
  function resize() {
    const w = innerWidth, h = innerHeight; camera.aspect = w / h;
    camera.zoom = camera.aspect < 1.05 ? Math.min(.71, camera.aspect * 1.48) : Math.min(.92, camera.aspect * .8);
    camera.setViewOffset(w, h, 0, camera.aspect < 1.05 ? -h * .045 : h * .045, w, h);
    dirty = true;
  }
  resize(); addEventListener('resize', resize);

  const view = document.getElementById('hero-view'), vc = view.getContext('2d', { alpha: false }), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let before = performance.now();
  function pose(now) {
    const dt = Math.min(.1, Math.max(0, (now - before) / 1000)); before = now;
    if (state.turnTarget !== undefined) {
      turn += (state.turnTarget - turn) * (1 - Math.exp(-dt * (state.turnTarget === 0 ? 3.4 : 18)));
      if (Math.abs(state.turnTarget - turn) < .001) turn = state.turnTarget;
    }
    state.turn = turn;
    orbit.theta -= 2 * Math.PI / 60 * 1.6 * dt;   // same speed as the old auto-rotate at 60 fps
    camera.position.setFromSpherical(orbit).add(target); camera.lookAt(target);
    const az = Math.atan2(camera.position.x, camera.position.z);
    scene.environmentRotation.y = az;   // keep the key light top-left of the screen
    const sx = -lightU.uLight.value.x * 2.3, sz = -lightU.uLight.value.z * 0.5;
    shadow.position.x = sx * Math.cos(az) + sz * Math.sin(az); shadow.position.z = -sx * Math.sin(az) + sz * Math.cos(az);
  }

  const COVER = .165, GONE = .6;   // scroll range of the wipe: the story starts to show, the hero is fully wiped away
  let odd = false, wasLive = null, drew = false;
  // Returns whether the story must be drawn in this frame. still3d: a slow device, so the bottle only redraws when something changes.
  function render(now, first, still3d) {
    const t = state.t, live = !first && t < COVER && document.documentElement.classList.contains('opened');
    view.style.display = t >= GONE ? 'none' : '';   // a fast scroll can jump over the end of the wipe
    if (t >= GONE) { before = now; wasLive = null; document.documentElement.classList.remove('hero-live'); return true; }
    // phones: during the wipe two views are drawn, so the hero refreshes every other frame
    const turning = state.turnTarget !== undefined && Math.abs(state.turnTarget - turn) > .001;
    const skip = still3d && !first ? !dirty && live === wasLive && !(turning && t < COVER) : lite && !first && t >= COVER && (odd = !odd);
    drew = !skip;
    if (skip && still3d) before = now;
    if (!skip) {
      dirty = false; wasLive = live;
      pose(now); dress(); renderer.render(scene, camera); undress();
      if (!live) {   // the story needs the renderer's canvas (or the intro is moving the page): keep the hero as a picture on top
        const s = renderer.domElement;
        if (view.width !== s.width || view.height !== s.height) { view.width = s.width; view.height = s.height; }
        vc.drawImage(s, 0, 0);
      }
    }
    document.documentElement.classList.toggle('hero-live', live);
    const edge = (t - .2) / .36 * 100, fade = Math.min(1, Math.max(0, (t - .26) / .22));
    view.style.maskImage = still || t < COVER ? 'none' : `linear-gradient(to top right,transparent ${edge - 9}%,black ${edge + 9}%)`;
    view.style.opacity = still ? 1 - fade * fade * (3 - 2 * fade) : 1;
    return first || (t >= COVER && !(skip && t < .4));
  }
  function compile() { dress(); const done = renderer.compileAsync(scene, camera); undress(); return done; }

  /* ---------- falling petals and the petal wipe ---------- */
  const cv = document.getElementById('hero-petals'), sv = document.getElementById('hero-sweep'), sc = sv.getContext('2d'); let c = cv.getContext('2d'); const c1 = c;
  let grid = null, W, H, SW, SH, dpr; const fit = () => { dpr = Math.min(devicePixelRatio, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; SW = sv.clientWidth; SH = sv.clientHeight; sv.width = SW * dpr; sv.height = SH * dpr; grid = null; }; fit(); addEventListener('resize', fit);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const mk = (top) => { const z = Math.random(); return { z, x: rnd(0, W), y: top ? rnd(-H * .2, H) : rnd(-80, -20), s: (10 + z * z * Math.min(36,W*.06)) * (Math.random() < .35 ? 2 : 1), vy: 14 + z * 60, sw: rnd(.4, 1.1), ph: rnd(0, 6.3), rx: rnd(0, 6.3), rz: rnd(0, 6.3), sp: rnd(.5, 1.6), k: Math.random() }; };
  const P = Array.from({ length: 20 }, () => mk(true)).sort((a, b) => a.z - b.z);
  const petal = (s, light, k) => {   // rose-style petal: wide rounded top with a soft notch, narrow base, veins, edge light, curl shading
    const w = s * (.85 + k * .25), n = s * .08;
    c.beginPath(); c.moveTo(0, s);   // base
    c.bezierCurveTo(w * .35, s * .55, w * 1.15, s * .05, w * .8, -s * .55);
    c.bezierCurveTo(w * .6, -s * 1.02, n * 3, -s * 1.02, 0, -s * .98);   // right shoulder to notch
    c.bezierCurveTo(-n * 3, -s * 1.04, -w * .7, -s * 1.0, -w * .85, -s * .5);
    c.bezierCurveTo(-w * 1.1, s * .05, -w * .35, s * .55, 0, s); c.closePath();
    const L = light;
    const g = c.createLinearGradient(0, s, 0, -s);   // deep at the base, lighter and more translucent at the rim
    g.addColorStop(0, `hsl(348,85%,${10 + L * 5}%)`); g.addColorStop(.45, `hsl(349,75%,${22 + L * 10}%)`); g.addColorStop(1, `hsl(352,65%,${36 + L * 14}%)`);
    c.fillStyle = g; c.fill();
    c.save(); c.clip();
    const side = c.createLinearGradient(-w, 0, w, 0);   // one edge catches light, the other falls into shade
    side.addColorStop(0, 'rgba(0,0,0,.28)'); side.addColorStop(.5, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(255,150,160,.22)');
    c.fillStyle = side; c.fillRect(-w * 1.3, -s * 1.1, w * 2.6, s * 2.2);
    const rim = c.createRadialGradient(0, -s * .7, s * .05, 0, -s * .7, s * .75);   // light glowing through the thin top
    rim.addColorStop(0, 'rgba(255,170,175,.35)'); rim.addColorStop(1, 'rgba(255,170,175,0)');
    c.fillStyle = rim; c.fillRect(-w * 1.3, -s * 1.1, w * 2.6, s * 2.2);
    const f0 = c.filter, bl = Math.max(.5, s * .02); c.filter = (f0 === 'none' ? '' : f0 + ' ') + `blur(${bl}px)`;   // veins are soft, not drawn lines
    c.lineCap = 'round';
    for (let i = -4; i <= 4; i++) {   // fine veins that fade out toward the rim, each slightly different
      const j = Math.sin(i * 7.3 + k * 11) * .06, len = .62 + .14 * Math.cos(i * .9) + j;
      const vg = c.createLinearGradient(0, s * .95, 0, -s * len);
      vg.addColorStop(0, 'rgba(40,0,12,.0)'); vg.addColorStop(.35, 'rgba(40,0,12,.13)'); vg.addColorStop(1, 'rgba(40,0,12,0)');
      c.strokeStyle = vg; c.lineWidth = Math.max(.7, s * (.022 - Math.abs(i) * .002));
      c.beginPath(); c.moveTo(0, s * .95); c.quadraticCurveTo(i * w * .13 + j * w, s * .15, i * w * .24 + j * w, -s * len); c.stroke();
    }
    c.filter = f0;
    c.restore();
    c.filter = (f0 === 'none' ? '' : f0 + ' ') + `blur(${bl * .8}px)`; c.lineWidth = Math.max(.6, s * .014); c.strokeStyle = `rgba(255,170,180,${.1 + L * .08})`; c.stroke(); c.filter = f0;   // thin bright edge
  };
  // transition petals: the real petal photo, already transparent; falls back to the drawn petal until it has loaded
  let photo = null;
  { const im = new Image(); im.onload = () => {
      const x0 = 380, y0 = 95, w0 = 1005, h0 = 725, k = document.createElement('canvas'); k.width = 400; k.height = Math.round(400 * h0 / w0);
      const kc = k.getContext('2d'); kc.drawImage(im, x0, y0, w0, h0, 0, 0, k.width, k.height); photo = k; };
    im.src = 'images/petal-photo.webp'; }
  const fb = [];
  const sprites = [];   // petals are drawn once, then stamped: cheap enough for a whole field
  const drawn = i => { const o = document.createElement('canvas'); o.width = o.height = 260; const g = o.getContext('2d'), prev = c; c = g; g.translate(130, 130); petal(100, i % 2, (i * 37 % 10) / 10); c = prev; return o; };
  const sprite = i => {
    if (sprites[i]) return sprites[i];
    if (!photo) return fb[i] ??= drawn(i);   // photo not ready yet: stand-in
    const o = document.createElement('canvas'); o.width = o.height = 260; const g = o.getContext('2d');
    g.translate(130, 130); if (i % 2) g.scale(-1, 1); g.rotate(-.2);
    g.filter = `brightness(${1.05 + (i % 4) * .14}) contrast(.92) hue-rotate(${((i * 5) % 11) - 5}deg) saturate(${.95 + (i % 3) * .08})`;
    const w = 250, h = w * photo.height / photo.width; g.drawImage(photo, -w / 2, -h / 2, w, h);
    return sprites[i] = o;
  };
  // Each petal's blur never changes, so it is baked into a padded copy of the sprite once, instead of running a canvas blur filter per petal on every frame.
  // The live filter blurs in screen pixels, so the baked blur is the screen blur divided by the draw scale. Strengths are bucketed so the copies are reused.
  const softBlur = matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) <= 820;   // softer blur is cheaper to draw on phones
  const blurCache = new Map();
  const blurred = (i, screenBlur, scale) => {
    const base = sprite(i); if (base !== sprites[i]) return null;   // photo not loaded yet: keep the live filter for now
    const sb = screenBlur / scale; if (sb < .4) return { o: base, pad: 0 };
    const q = Math.round(Math.log(sb / .4) / Math.log(1.25)), key = i + '|' + q;
    let e = blurCache.get(key);
    if (!e) {
      const b = .4 * Math.pow(1.25, q), pad = Math.ceil(b * 3) + 2, o = document.createElement('canvas'); o.width = o.height = 260 + 2 * pad;
      const g = o.getContext('2d'); g.filter = `blur(${b}px)`; g.drawImage(base, pad, pad);
      e = { o, pad }; blurCache.set(key, e);
      if (blurCache.size > 48) blurCache.delete(blurCache.keys().next().value);   // keep memory bounded
    }
    return e;
  };
  const build = () => {   // random scatter: jittered grid (so nothing is left bare), random sizes, turns and stacking order
    const cs = Math.max(SW, SH) / 14, g = [];
    // see-through spots on purpose: a few in the middle, a few along the bottom edge, a few anywhere
    const holes = [];
    for (let i = 0; i < 4; i++) holes.push([SW * (.3 + .4 * ((i % 2) + rnd(.15, .85)) / 2), SH * (.28 + .4 * ((i >> 1) + rnd(.15, .85)) / 2)]);   // one per quarter of the middle, so none merge
    for (let i = 0; i < 5; i++) holes.push([SW * (.08 + .84 * (i + rnd(.1, .9)) / 5), SH * rnd(.86, .97)]);
    for (let i = 0; i < 4; i++) holes.push([SW * (.05 + .9 * (i + rnd(.15, .85)) / 4), SH * rnd(.08, .8)]);
    for (const o of [0, .5, .25, .75]) for (let y = -cs; y < SH + cs; y += cs) for (let x = -cs; x < SW + cs; x += cs) {
      const px = x + o * cs + rnd(-.6, .6) * cs, py = y + o * cs + rnd(-.6, .6) * cs;
      if (Math.random() < .04 || holes.some(h => Math.hypot(px - h[0], py - h[1]) < cs * .5)) continue;   // four overlapping layers: a missing petal only leaves a small hole
      g.push({ x: px, y: py, u: Math.min(1, Math.max(0, (px / SW + 1 - py / SH) / 2)), s: cs * rnd(.6, .9) * (Math.random() < .2 ? 1.6 : Math.random() < .3 ? .8 : 1), r: rnd(0, 6.3), sp: rnd(-1, 1), v: Math.floor(rnd(0, 8)) });
    }
    return g.sort(() => Math.random() - .5);
  };
  let last = performance.now(), cleared = false;
  function petals(now) {
    const dt = Math.max(0, Math.min((now - last) / 1000, .05)), t = state.t, mx = state.mx, my = state.my; last = now;
    if (t === 1) { if (!cleared) { cleared = true; sc.clearRect(0, 0, SW, SH); } return; }
    cleared = false; cv.style.opacity = Math.max(0, 1 - t * 4);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    if (t < .25) for (const p of P) {
      if (!still) {
        const wind = 1 + .32 * Math.sin(now * .0007) + .18 * Math.sin(now * .0019 + 1), go = dt * wind;
        const vx = 95 + p.z * 155;   // near petals cross faster
        p.ph += p.sw * go * 1.6; p.rx += p.sp * go; p.rz += p.sp * .6 * go;
        p.x += (vx + Math.cos(p.ph) * 26) * go;
        p.y += (vx * H / W * (.25 + p.k * 1.1) + Math.sin(p.ph) * 48 * (.4 + p.z)) * go;
      }
      if (p.y > H + 100 || p.x > W + 100) {   // back to the top-left corner
        const side = Math.random() < .5;
        Object.assign(p, mk(false), { z: p.z, x: side ? rnd(-100, -40) : rnd(-60, W * .5), y: side ? rnd(-40, H * .6) : rnd(-100, -40) });
      }
      const clearance = Math.min(1,Math.max(.8,(Math.abs(p.x/W-.5)-(W<H ? .28 : .13))*12));   // dimmed, not hidden, behind the bottle
      const flip = Math.cos(p.rx);   // tumbling: the petal turns edge-on and back
      c.save(); c.translate(p.x, p.y); c.rotate(p.rz); c.scale(.35 + .65 * Math.abs(flip), 1);
      c.globalAlpha = clearance; const screenBlur = Math.abs(p.z - .45) * 7 * (softBlur ? .7 : 1);
      const baked = blurred(Math.floor(p.k * 8), screenBlur, p.s / 110);
      c.filter = baked ? 'none' : `blur(${screenBlur}px)`;
      if (baked) { c.scale(p.s / 110, p.s / 110); c.drawImage(baked.o, -130 - baked.pad, -130 - baked.pad); }   // the photo petal, blur already baked in
      else { c.scale(p.s / 110, p.s / 110); c.drawImage(sprite(Math.floor(p.k * 8)), -130, -130); }
      c.restore();
    }
    // scroll-driven transition: a field of small petals, arranged together, washes across the frame from the bottom-left to the top-right. Each petal turns in, they cover the screen, then each turns out in the same order.
    sc.setTransform(dpr, 0, 0, dpr, 0, 0); sc.clearRect(0, 0, SW, SH);
    if (t > 0 && t < 1 && !still) {
      grid ??= build();
      const ease = u => u * u * (3 - 2 * u), cl = u => Math.min(1, Math.max(0, u)), d = Math.hypot(SW, SH) * .2;
      for (const p of grid) {
        const travel = .32, duration = .2;   // smaller travel = wider band
        const a = ease(cl((t - p.u * travel) / duration)), b = ease(cl((t - (1-travel-duration) - p.u * travel) / duration)), k = a * (1 - b);
        if (k < .01) continue;
        const off = (b - (1 - a)) * d;   // arrives from the bottom-left, leaves to the top-right
        // petals near the mouse slide out of its way, opening a window onto what is behind
        const bx = p.x + off * .707, by = p.y - off * .707, R = 40 + p.s * 1.1, dist = Math.hypot(bx - mx, by - my) || 1;
        const push = Math.max(0, R - dist);
        p.ox = (p.ox || 0) + ((bx - mx) / dist * push - (p.ox || 0)) * .12;
        p.oy = (p.oy || 0) + ((by - my) / dist * push - (p.oy || 0)) * .12;
        sc.save(); sc.translate(bx + p.ox, by + p.oy);
        const small = 1 - .35 * Math.min(1, Math.hypot(p.ox, p.oy) / R); sc.scale(small, small); sc.rotate(p.r + ((1 - a) + b) * p.sp * 2.2);
        sc.scale(p.s / 100 * k * (.75 + .25 * Math.abs(Math.cos(p.sp * 3 + t * 5))), p.s / 100 * k); sc.globalAlpha = Math.min(1, k * 1.6);
        sc.imageSmoothingQuality = 'high'; sc.drawImage(sprite(p.v), -130, -130); sc.restore();
      }
    }
  }
  return { redraw() { dirty = true; }, get drew() { return drew; }, render, compile, petals, scene, camera };
}
