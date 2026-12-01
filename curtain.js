// ─────────────────────────────────────────────────────────────
// Cortina de cinema em WebGL (three.js) para o splash do Cine Fer.
// Dois painéis de veludo com dobras (shader) que se recolhem para
// as laterais, revelando "Bem-vinda ao Cine Fer".
// Easing cinematográfico inspirado no cubic-bezier(.22, 1, .36, 1).
// Fallback (CSS) cuidado em style.css / index.html quando este módulo
// não roda (sem WebGL, reduced-motion) ou falha ao carregar.
// ─────────────────────────────────────────────────────────────

const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js";
const GSAP_URL = "https://cdn.jsdelivr.net/npm/gsap@3.12.5/+esm";

(async () => {
  const root = document.documentElement;
  const splash = document.getElementById("splash");
  const canvas = document.getElementById("curtain-canvas");
  const textEl = splash && splash.querySelector("p");

  // Só rodamos se o head marcou suporte (WebGL + sem reduced-motion).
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
    // CDN indisponível (ex.: offline / file://): volta para a cortina CSS,
    // reativando as regras do fallback ao remover a classe.
    root.classList.remove("curtain-webgl");
    return;
  }

  // ── Cena ──
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 2;

  // Shader de veludo: dobras verticais, iluminação de topo e brilho
  // dourado na junção (que some conforme a cortina abre).
  const vertex = /* glsl */ `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uOpen;
    void main() {
      vUv = uv;
      vec3 p = position;
      // leve respiração/balanço do tecido antes de abrir
      float sway = sin(uv.y * 5.0 + uTime * 1.2) * 0.012 * (1.0 - uOpen);
      p.x += sway;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `;

  const fragment = /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform float uOpen;
    uniform float uFolds;
    uniform float uInnerX;      // uv.x da borda interna (junção)
    uniform vec3  uDeep;
    uniform vec3  uShadow;
    uniform vec3  uLit;
    uniform vec3  uGold;

    void main() {
      float w = vUv.x;
      // pregas verticais
      float band = sin(w * uFolds * 6.2831853);
      float shade = pow(0.5 + 0.5 * band, 1.6);          // vales mais escuros
      float threads = 0.97 + 0.03 * sin(w * uFolds * 60.0); // textura fina de veludo
      vec3 col = mix(uShadow, uLit, shade) * threads;
      col = mix(uDeep, col, 0.85);
      // iluminação vertical: topo mais claro, base mais escura
      col *= mix(0.68, 1.06, smoothstep(0.0, 0.4, vUv.y));
      col *= mix(0.55, 1.0, smoothstep(0.0, 0.22, vUv.y));
      // brilho dourado na junção, some ao abrir
      float rim = smoothstep(0.05, 0.0, abs(vUv.x - uInnerX)) * (1.0 - uOpen);
      col += uGold * rim * 0.5;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const makeMaterial = (innerX) =>
    new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uFolds: { value: 9.0 },
        uInnerX: { value: innerX },
        uDeep: { value: new THREE.Color(0x3a0808) },
        uShadow: { value: new THREE.Color(0x4a0d0d) },
        uLit: { value: new THREE.Color(0x8e1b1b) },
        uGold: { value: new THREE.Color(0xc9a24b) },
      },
    });

  const matLeft = makeMaterial(1.0); // junção na direita do painel esquerdo
  const matRight = makeMaterial(0.0); // junção na esquerda do painel direito

  // Pivôs nas bordas externas: ao escalar X para ~0, o tecido se recolhe.
  const leftPivot = new THREE.Group();
  const rightPivot = new THREE.Group();
  const leftMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 2, 48, 8), matLeft);
  const rightMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 2, 48, 8), matRight);
  leftPivot.add(leftMesh);
  rightPivot.add(rightMesh);
  scene.add(leftPivot, rightPivot);

  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.left = -aspect;
    camera.right = aspect;
    camera.top = 1;
    camera.bottom = -1;
    camera.updateProjectionMatrix();

    const panelW = aspect * 1.02; // leve sobreposição no centro (sem fresta)
    leftMesh.geometry.dispose();
    rightMesh.geometry.dispose();
    leftMesh.geometry = new THREE.PlaneGeometry(panelW, 2, 48, 8);
    rightMesh.geometry = new THREE.PlaneGeometry(panelW, 2, 48, 8);
    // Painel esquerdo: borda externa em -aspect; mesh deslocado p/ direita.
    leftPivot.position.x = -aspect;
    leftMesh.position.x = panelW / 2;
    // Painel direito: espelhado.
    rightPivot.position.x = aspect;
    rightMesh.position.x = -panelW / 2;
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

  // ── Timeline (GSAP) — mantém a duração ~3.6s do splash original ──
  const open = { v: 0 };
  const cinema = "power4.out"; // ~ cubic-bezier(.22, 1, .36, 1)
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
    // respiro inicial com a cortina fechada
    .to({}, { duration: 0.4 })
    // abertura: recolhe os painéis para as laterais
    .to(leftPivot.scale, { x: 0.06, duration: 1.6, ease: cinema }, "open")
    .to(rightPivot.scale, { x: 0.06, duration: 1.6, ease: cinema }, "open")
    .to(open, {
      v: 1,
      duration: 1.6,
      ease: cinema,
      onUpdate: () => {
        matLeft.uniforms.uOpen.value = open.v;
        matRight.uniforms.uOpen.value = open.v;
      },
    }, "open")
    // texto surge enquanto a cortina abre
    .fromTo(textEl, { opacity: 0, scale: 0.94 },
      { opacity: 1, scale: 1, duration: 1.0, ease: "power2.out" }, "open+=0.45")
    // respira com o texto visível
    .to({}, { duration: 0.8 });
})();
