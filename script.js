// Ano no footer
document.getElementById("year").textContent = new Date().getFullYear();

// Nomes dos filmes nos cartazes (lidos do catálogo em movies.js):
// etiqueta que aparece ao passar o mouse / focar, com o título real.
const CATALOG = typeof MOVIES !== "undefined" ? MOVIES : null;
if (CATALOG) {
  document.querySelectorAll(".poster-hit").forEach((a) => {
    const id = new URL(a.href, location.href).searchParams.get("id");
    const movie = CATALOG[id];
    const name = movie && movie.title;
    if (!name) return;
    a.setAttribute("aria-label", "Assistir " + name);
    const label = document.createElement("span");
    label.className = "poster-label";
    label.textContent = name;
    a.appendChild(label);
  });
}

// Remove splash do DOM após a animação de fade out (fallback CSS)
const splash = document.getElementById("splash");
if (splash) {
  splash.addEventListener("animationend", () => {
    splash.style.display = "none";
  });

  // Rede de segurança: se a cortina WebGL foi ativada mas o módulo não
  // concluiu (ex.: CDN indisponível), não deixa o splash preso na tela.
  if (document.documentElement.classList.contains("curtain-webgl")) {
    setTimeout(() => {
      if (document.body.contains(splash) && splash.style.display !== "none") {
        splash.style.transition = "opacity .5s ease";
        splash.style.opacity = "0";
        setTimeout(() => splash.remove(), 600);
      }
    }, 7000);
  }
}
