// Ano no footer
document.getElementById("year").textContent = new Date().getFullYear();

// Avisos por placa
const AVISOS = {
  wc: {
    head: "WC",
    text: "É sério que você esperava encontrar um banheiro aqui? Vai lá esvaziar, corre!",
  },
  pipocas: {
    head: "Pipocas & Bebidas",
    text: "Lamento informar, mas vai ter que recorrer ao iFood...",
  },
};

const tipo = new URLSearchParams(location.search).get("tipo");
const aviso = AVISOS[tipo];

const titleEl = document.getElementById("notice-title");
const textEl = document.getElementById("notice-text");

if (aviso) {
  titleEl.textContent = aviso.head;
  textEl.textContent = aviso.text;
  document.title = "Cine Fer - " + aviso.head;
} else {
  titleEl.textContent = "Aviso";
  textEl.textContent = "Nada por aqui.";
}
