"use strict";

// Animaciones de entrada con ScrollReveal. Si la librería no carga, la página se ve igual, sin animación.
(() => {
  if (!window.ScrollReveal || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const sr = ScrollReveal({ distance: "70px", origin: "bottom", duration: 1200, delay: 150, easing: "cubic-bezier(.2,.7,.2,1)", viewFactor: 0.15, reset: true, cleanup: true });
  const revelar = (selector, opciones) => document.querySelector(selector) && sr.reveal(selector, opciones);

  // Portada
  revelar(".portada header > *", { interval: 220, origin: "left" });
  revelar(".accion", { interval: 300, delay: 600, scale: 0.85 });
  revelar(".portada main > section", { delay: 1000, interval: 250 });
  revelar(".pasos li", { delay: 1400, interval: 300, scale: 0.85 });

  // Aplicación: solo bloques fijos, para no repetir la animación cada vez que se redibujan los datos
  revelar("#panel-monitor > section + section");
})();
