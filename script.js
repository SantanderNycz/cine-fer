// Ano no footer
document.getElementById("year").textContent = new Date().getFullYear();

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
