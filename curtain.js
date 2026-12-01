// ─────────────────────────────────────────────────────────────
// Cortina de cinema 3D em WebGL (three.js) para o splash do Cine Fer.
// Dois painéis de veludo com dobras reais (deslocamento em Z + normais
// calculadas para iluminação), que se recolhem para as laterais
// adensando as pregas, revelando "Bem-vinda ao Cine Fer".
// Câmera em perspectiva para dar profundidade.
// Fallback (CSS) em style.css/index.html quando este módulo não roda
// (sem WebGL, reduced-motion) ou falha ao carregar.
// ─────────────────────────────────────────────────────────────

const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js";
const GSAP_URL = "https://cdn.jsdelivr.net/npm/gsap@3.12.5/+esm";

(async () => {
  const root = document.documentElement;
  const splash = document.getElementById("splash");
  const canvas = document.getElementById("curtain-canvas");
  const textEl = splash && splash.querySelector("p");

  if (!splash || !canvas || !textEl || !root.classList.contains("curtain-webgl")) return;

  const finish = () => {
    splash.style.transition = "opacity .55s ease";
    splash.style.opacity = "0";
    setTimeout(() => splash.remove(), 600);
  };

  let THREE, gsap;
  try {
    const [three, gsapMod] = await Promise.all([import(THREE_URL), import(GSAP_URL)]);
    THREE = three;
    gsap = gsapMod.gsap || gsapMod.default;
    if (!THREE || !gsap) throw new Error("libs ausentes");
  } catch (e) {
    root.classList.remove("curtain-webgl"); // volta para a cortina CSS
    return;
  }

  // ── Renderer / cena / câmera em perspectiva ──
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();

  const FOV = 32;
  const dist = 1 / Math.tan((FOV * Math.PI) / 180 / 2); // faz y:[-1,1] preencher a tela
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);
  camera.position.set(0, 0, dist);

  // ── Shaders ──
  const vertex = /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    varying vec3 vN;
    uniform float uTime;
    uniform float uOpen;
    uniform float uAspect;
    uniform float uFolds;
    uniform float uAmp;
    uniform float uSign;   // -1 painel esquerdo, +1 painel direito

    const float TAU = 6.2831853;

    void main() {
      vUv = uv;
      float t = uv.x;                 // 0 = borda externa, 1 = junção (centro)
      float y = (uv.y - 0.5) * 2.0;   // -1 base .. +1 topo

      float outerX = uSign * uAspect; // borda externa (lateral da tela)
      float innerNow = mix(0.0, outerX, uOpen); // junção recua p/ a lateral ao abrir
      float x = mix(outerX, innerNow, t);

      // Pregas: mais profundas e densas conforme recolhe
      float phase = t * uFolds * TAU;
      float amp = uAmp * (0.45 + 0.75 * uOpen);
      float env = mix(0.78, 1.0, smoothstep(1.0, -1.0, y)); // menos presas no topo
      float z = sin(phase) * amp * env;
      z += sin(y * 3.0 + uTime * 1.4) * 0.015 * (1.0 - uOpen); // leve respiração

      // Normal analítica a partir da derivada das pregas
      float dzdt = cos(phase) * uFolds * TAU * amp * env;
      float denom = innerNow - outerX;
      denom = sign(denom) * max(abs(denom), 0.25);
      float dzdx = dzdt / denom;
      vN = normalize(vec3(-dzdx, 0.0, 1.0));

      gl_Position = projectionMatrix * modelViewMatrix * vec4(x, y, z, 1.0);
    }
  `;

  const fragment = /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    varying vec3 vN;
    uniform float uOpen;
    uniform float uSign;
    uniform vec3  uDeep;
    uniform vec3  uLit;
    uniform vec3  uGold;

    void main() {
      vec3 N = normalize(vN);
      // Luz-chave frontal levemente vinda do centro (ilumina a junção)
      vec3 L = normalize(vec3(-uSign * 0.35, 0.22, 0.9));
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 H = normalize(L + V);

      float diff = clamp(dot(N, L), 0.0, 1.0);
      float spec = pow(clamp(dot(N, H), 0.0, 1.0), 10.0); // brilho acetinado do veludo
      float ambient = 0.26;

      // Cor base: vales escuros -> cristas iluminadas
      vec3 col = mix(uDeep, uLit, smoothstep(0.08, 0.95, diff));
      col = col * (ambient + diff * 0.95) + uGold * spec * 0.3;

      // Gradiente vertical: topo mais claro, base mais escura
      col *= mix(0.58, 1.06, smoothstep(0.0, 0.5, vUv.y));

      // Facho dourado na junção, some ao abrir
      float rim = smoothstep(0.045, 0.0, abs(vUv.x - 1.0)) * (1.0 - uOpen);
      col += uGold * rim * 0.5;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const makeMaterial = (sign) =>
    new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      side: THREE.DoubleSide, // painel direito inverte o winding ao mapear
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uAspect: { value: 1 },
        uFolds: { value: 7.0 },
        uAmp: { value: 0.16 },
        uSign: { value: sign },
        uDeep: { value: new THREE.Color(0x2a0606) },
        uLit: { value: new THREE.Color(0x9e1f1f) },
        uGold: { value: new THREE.Color(0xd4a84f) },
      },
    });

  const matLeft = makeMaterial(-1);
  const matRight = makeMaterial(1);

  // Planos unitários — a geometria real é recalculada no vertex shader.
  const geo = () => new THREE.PlaneGeometry(1, 1, 140, 28);
  const leftMesh = new THREE.Mesh(geo(), matLeft);
  const rightMesh = new THREE.Mesh(geo(), matRight);
  scene.add(leftMesh, rightMesh);

  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    matLeft.uniforms.uAspect.value = aspect;
    matRight.uniforms.uAspect.value = aspect;
  }
  layout();
  window.addEventListener("resize", layout);

  // ── Loop de render ──
  const clock = new THREE.Clock();
  let raf = 0;
  const tick = () => {
    const t = clock.getElapsedTime();
    matLeft.uniforms.uTime.value = t;
    matRight.uniforms.uTime.value = t;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };
  tick();

  // ── Timeline (GSAP) — mantém a duração ~3.6s do splash ──
  const open = { v: 0 };
  const cinema = "power4.out"; // ≈ cubic-bezier(.22, 1, .36, 1)
  const tl = gsap.timeline({
    onComplete: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", layout);
      leftMesh.geometry.dispose();
      rightMesh.geometry.dispose();
      matLeft.dispose();
      matRight.dispose();
      renderer.dispose();
      finish();
    },
  });

  tl
    .to({}, { duration: 0.5 }) // respiro com a cortina fechada
    .to(open, {
      v: 1,
      duration: 1.7,
      ease: cinema,
      onUpdate: () => {
        matLeft.uniforms.uOpen.value = open.v;
        matRight.uniforms.uOpen.value = open.v;
      },
    }, "open")
    .fromTo(textEl, { opacity: 0, scale: 0.94 },
      { opacity: 1, scale: 1, duration: 1.0, ease: "power2.out" }, "open+=0.5")
    .to({}, { duration: 0.8 }); // respira com o texto visível
})();
