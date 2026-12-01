// ─────────────────────────────────────────────────────────────
// Cortina de cinema em WebGL (three.js) para o splash do Cine Fer.
// Réplica fiel da técnica do pick-and-seat.vercel.app: veludo com
// abraçadeira (puxa a base primeiro), forma drapeada, normais por
// derivadas de tela, foco de palco e "lights up".
// Fallback (CSS) em style.css/index.html quando este módulo não roda
// (sem WebGL / reduced-motion) ou falha ao carregar.
// ─────────────────────────────────────────────────────────────

const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js";

// Tempos (segundos) — total ≈ 3.7s, próximo do splash original.
const TIMING = { hold: 0.45, open: 1.9, rest: 0.45, exit: 0.9, lightsUp: 0.9 };

const smooth = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

(async () => {
  const root = document.documentElement;
  const splash = document.getElementById("splash");
  const canvas = document.getElementById("curtain-canvas");
  const textEl = splash && splash.querySelector("p");

  if (!splash || !canvas || !textEl || !root.classList.contains("curtain-webgl")) return;

  const finish = () => {
    splash.style.transition = "opacity .5s ease";
    splash.style.opacity = "0";
    setTimeout(() => splash.remove(), 550);
  };

  let THREE;
  try {
    THREE = await import(THREE_URL);
    if (!THREE) throw new Error("three ausente");
  } catch (e) {
    root.classList.remove("curtain-webgl"); // volta para a cortina CSS
    return;
  }

  // ── Shaders (portados da referência) ──
  const vertexShader = /* glsl */ `
    uniform float uOpen;    // 0 fechada, 1 recolhida na lateral
    uniform float uExit;    // 0 parada, 1 fora da tela
    uniform float uWidth;   // largura de uma cortina, em px
    uniform float uHeight;  // altura da cortina, em px
    uniform float uTime;
    varying vec3 vPos;
    varying float vT;
    varying float vDepth;

    const float FOLDS = 13.0;
    const float PI = 3.14159265;

    void main() {
      float t = position.x / uWidth;                         // 0 borda externa .. 1 centro
      float y01 = clamp(position.y / uHeight + 0.5, 0.0, 1.0); // 0 base .. 1 topo

      // Abraçadeira: a base é puxada primeiro, o topo vem atrás.
      float lead = y01 * 0.3;
      float p = clamp((uOpen - lead) / (1.0 - 0.3), 0.0, 1.0);
      p = p * p * (3.0 - 2.0 * p);

      // Forma: larga no topo (74%) e varre em curva até o canto de baixo.
      float target = max(0.74 * pow(max(y01, 0.0), 0.45), 0.08);
      float gathered = mix(1.0, target, p);
      float x = t * uWidth * gathered;

      // Balanço do tecido enquanto é puxado.
      float swing = sin(uTime * 3.0 + t * 4.0) * p * (1.0 - p) * 18.0 * (1.0 - y01);
      x += swing;
      x -= uExit * uWidth * 0.8;

      // Dobras: mais fundas onde o tecido está mais comprimido.
      float phase = t * FOLDS * 2.0 * PI;
      float amp = mix(16.0, 30.0, p * (1.0 - target));
      float fold = sin(phase);
      float z = (fold * 0.75 + sign(fold) * pow(abs(fold), 3.0) * 0.25) * amp;
      z += sin(phase * 0.5 + y01 * 3.0) * 3.0 * (1.0 - y01);

      vec3 pos = vec3(x, position.y, z);
      vPos = pos;
      vT = t;
      vDepth = z / amp;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform vec2 uResolution;
    uniform float uOpen;
    uniform float uLight;   // luzes do palco: 0 apagadas, 1 acesas
    varying vec3 vPos;
    varying float vT;
    varying float vDepth;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 velvetShade(vec3 pos, float depth) {
      vec3 n = normalize(cross(dFdx(pos), dFdy(pos)));
      if (n.z < 0.0) n = -n;
      vec3 light = normalize(vec3(0.15, 0.45, 1.0));
      float diffuse = clamp(dot(n, light), 0.0, 1.0);
      float facing = clamp(n.z, 0.0, 1.0);
      float sheen = pow(1.0 - facing, 2.2);            // brilho nas bordas das pregas
      float occlusion = mix(0.45, 1.0, smoothstep(-1.0, 0.6, depth));
      vec3 velvet = vec3(0.42, 0.1, 0.16);             // bordô #681D2B
      vec3 color = velvet * (0.18 + 0.95 * diffuse) * occlusion;
      color += vec3(0.85, 0.4, 0.46) * sheen * 0.26 * occlusion;
      return color;
    }

    void main() {
      vec3 color = velvetShade(vPos, vDepth);
      vec2 uv = gl_FragCoord.xy / uResolution;
      float spot = 1.0 - smoothstep(0.15, 0.95, length((uv - vec2(0.5, 0.45)) * vec2(1.1, 1.3)));
      color *= 0.5 + 0.75 * spot;
      color *= mix(0.55, 1.0, smoothstep(1.0, 0.82, uv.y));
      color *= mix(0.7, 1.0, smoothstep(0.0, 0.12, uv.y));
      color *= mix(1.0, 0.55, smoothstep(0.9, 1.0, vT) * (1.0 - uOpen)); // sombra na junção
      color *= 0.94 + 0.06 * hash(floor(gl_FragCoord.xy));
      color *= uLight;                                  // as luzes sobem do escuro
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  // ── Renderer / cena / câmera ortográfica em unidades de pixel ──
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
  camera.position.z = 500;

  function makeCurtain(side) {
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      extensions: { derivatives: true }, // dFdx/dFdy
      uniforms: {
        uOpen: { value: 0 },
        uExit: { value: 0 },
        uLight: { value: 0 },
        uTime: { value: 0 },
        uWidth: { value: 1 },
        uHeight: { value: 1 },
        uResolution: { value: new THREE.Vector2(1, 1) },
      },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), mat);
    mesh.scale.x = side === "left" ? 1 : -1; // painel direito espelhado
    scene.add(mesh);
    return { mat, mesh, side };
  }

  const curtains = [makeCurtain("left"), makeCurtain("right")];

  function layout() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.left = -W / 2;
    camera.right = W / 2;
    camera.top = H / 2;
    camera.bottom = -H / 2;
    camera.updateProjectionMatrix();

    const h = W / 2 + 3; // leve sobreposição no centro
    const g = H + 40;
    for (const c of curtains) {
      c.mesh.geometry.dispose();
      const geo = new THREE.PlaneGeometry(h, g, 220, 48);
      geo.translate(h / 2, 0, 0); // borda externa em x=0, estende até x=h
      c.mesh.geometry = geo;
      c.mesh.position.x = c.side === "left" ? -W / 2 : W / 2;
      c.mat.uniforms.uWidth.value = h;
      c.mat.uniforms.uHeight.value = g;
      c.mat.uniforms.uResolution.value.set(canvas.width, canvas.height);
    }
  }
  layout();
  window.addEventListener("resize", layout);

  // ── Loop: anima os uniforms (como a referência, sem GSAP) ──
  const start = performance.now();
  let raf = 0;
  let done = false;

  const cleanup = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", layout);
    for (const c of curtains) {
      c.mesh.geometry.dispose();
      c.mat.dispose();
    }
    renderer.dispose();
  };

  const frame = () => {
    const n = (performance.now() - start) / 1000;
    const open = clamp01((n - TIMING.hold) / TIMING.open);
    const exit = clamp01((n - TIMING.hold - TIMING.open - TIMING.rest) / TIMING.exit);
    const lights = smooth(clamp01(n / TIMING.lightsUp));

    for (const c of curtains) {
      c.mat.uniforms.uOpen.value = open;
      c.mat.uniforms.uExit.value = exit * exit;
      c.mat.uniforms.uLight.value = lights;
      c.mat.uniforms.uTime.value = n;
      c.mat.uniforms.uResolution.value.set(canvas.width, canvas.height);
    }

    // Texto fica ATRÁS da cortina (z-index menor que o canvas): acende com
    // as luzes do palco e é revelado conforme as cortinas se abrem.
    textEl.style.opacity = lights.toFixed(3);

    renderer.render(scene, camera);

    if (exit >= 1 && !done) {
      done = true;
      cleanup();
      finish();
      return;
    }
    raf = requestAnimationFrame(frame);
  };
  frame();
})();
