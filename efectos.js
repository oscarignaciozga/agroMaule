"use strict";

// Animaciones de entrada con ScrollReveal. Si la librería no carga, la página se ve igual, sin animación.
(() => {
  if (!window.ScrollReveal || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const sr = ScrollReveal({ distance: "24px", origin: "bottom", duration: 700, easing: "cubic-bezier(.2,.7,.2,1)", viewFactor: 0.1, cleanup: true });
  const revelar = (selector, opciones) => document.querySelector(selector) && sr.reveal(selector, opciones);

  // Portada
  revelar(".portada header > *", { interval: 120, origin: "left" });
  revelar(".accion", { interval: 140 });
  revelar(".portada main > section", { interval: 80 });
  revelar(".pasos li", { interval: 140, scale: 0.96 });

  // Aplicación: solo bloques fijos, para no repetir la animación cada vez que se redibujan los datos
  revelar("#panel-monitor > section + section");
})();
