// Transição suave entre páginas: ao clicar num link interno, faz um
// fade-out antes de navegar. O fade-in é feito pelo CSS (pageIn).
(function () {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a) return;
    if (a.target === "_blank" || a.hasAttribute("download")) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;

    let url;
    try {
      url = new URL(a.href, location.href);
    } catch {
      return;
    }
    if (url.origin !== location.origin) return; // só links internos
    if (url.href === location.href) return; // mesma página / âncora

    e.preventDefault();
    document.body.classList.add("leaving");
    setTimeout(() => {
      location.href = a.href;
    }, 340);
  });

  // Se o usuário voltar pelo histórico, garante que a página reapareça.
  window.addEventListener("pageshow", () => {
    document.body.classList.remove("leaving");
  });
})();
