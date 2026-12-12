"use strict";

// Explicaciones en lenguaje simple de los términos técnicos
const GLOSARIO = {
  semaforo: ["Semáforo", "Cada día se marca en verde (favorable), amarillo (precaución) o rojo (desfavorable) según el pronóstico."],
  deriva: ["Deriva", "Parte del producto pulverizado que el viento arrastra fuera del cultivo, por ejemplo al predio vecino."],
  aptas: ["Horas aptas", "Horas en que el viento, la temperatura y la lluvia pronosticados permiten hacer la labor."],
  umbral: ["Umbral", "Valor límite que activa un color o una alerta, por ejemplo ráfagas de 50 km/h."],
  eficiencia: ["Eficiencia de riego", "De cada 100 litros que aplicas, cuántos aprovechan las plantas. El resto se pierde por evaporación, viento o escurrimiento. El goteo pierde menos que el surco."],
  kc: ["Coeficiente de cultivo (Kc)", "Indica cuánta agua usa tu cultivo comparado con un pasto de referencia. 1 es igual que el pasto; 1,2 es un 20 % más."],
  eto: ["ET₀ (evapotranspiración de referencia)", "Agua que en un día se evapora del suelo y transpira un pasto bien regado. Mientras más calor, sol y viento, más alta."],
  demanda: ["Demanda del cultivo", "Agua que se estima que usará el cultivo en 7 días: ET₀ multiplicada por Kc."],
  lamina: ["Lámina a aplicar", "Altura de agua que hay que reponer. 1 mm equivale a 1 litro por metro cuadrado, o 10 m³ por hectárea."],
  mojamiento: ["Mojamiento", "Litros de mezcla (agua más producto) que se usan para cubrir una hectárea."],
  dosis: ["Dosis", "Cantidad de producto comercial que indica la etiqueta. Nunca uses más de lo indicado."],
  jornada: ["Jornada", "El trabajo de una persona durante un día."],
  faena: ["Faena", "La labor de campo que quieres programar."],
  deficit: ["Déficit de agua", "Agua que la lluvia no alcanza a reponer: ET₀ menos lluvia."],
  prob: ["Probabilidad de lluvia", "Qué tan posible es que llueva. 30 % significa 3 posibilidades entre 10."],
  rafaga: ["Ráfaga", "Golpe de viento breve y más fuerte que el viento promedio."],
  cape: ["CAPE", "Energía disponible en la atmósfera para formar nubes de tormenta. Mientras más alta, más posible es el granizo."],
  escarcha: ["Escarcha y helada", "La escarcha es el hielo que se forma sobre las plantas. Puede aparecer con 2 °C en el aire, porque las hojas se enfrían más."],
  uf: ["UF", "Unidad de fomento: valor en pesos que se ajusta a diario según la inflación."],
  utm: ["UTM", "Unidad tributaria mensual: valor en pesos usado para impuestos y multas."],
};

// Devuelve el ícono "?" de un término; es un span para no interferir con las etiquetas de los campos
const ayuda = (clave) => `<span class="ayuda" tabindex="0" role="button" data-ayuda="${clave}" aria-label="Qué significa ${GLOSARIO[clave][0]}">?</span>`;

(() => {
  const globo = document.createElement("div");
  globo.id = "globo";
  globo.setAttribute("role", "tooltip");
  globo.hidden = true;
  document.body.appendChild(globo);
  let actual = null;

  function mostrar(el) {
    if (actual && actual !== el) actual.removeAttribute("aria-describedby");
    actual = el;
    const [titulo, texto] = GLOSARIO[el.dataset.ayuda];
    globo.innerHTML = `<strong>${titulo}</strong>${texto}`;
    globo.hidden = false;
    el.setAttribute("aria-describedby", "globo");
    // Se ubica bajo el ícono sin salirse de la pantalla; si no cabe abajo, va arriba
    const r = el.getBoundingClientRect(), g = globo.getBoundingClientRect();
    const x = Math.max(8, Math.min(r.left + r.width / 2 - g.width / 2, document.documentElement.clientWidth - g.width - 8));
    const y = r.bottom + 6 + g.height > innerHeight ? r.top - g.height - 6 : r.bottom + 6;
    globo.style.left = x + "px";
    globo.style.top = y + "px";
  }
  function ocultar() {
    globo.hidden = true;
    if (actual) actual.removeAttribute("aria-describedby");
    actual = null;
  }

  const icono = (ev) => ev.target.closest && ev.target.closest("[data-ayuda]");
  document.addEventListener("mouseover", (ev) => icono(ev) && mostrar(icono(ev)));
  document.addEventListener("mouseout", (ev) => icono(ev) && ocultar());
  document.addEventListener("focusin", (ev) => icono(ev) && mostrar(icono(ev)));
  document.addEventListener("focusout", (ev) => icono(ev) && ocultar());
  // Toque en celular: muestra la explicación sin activar el campo que lo contiene
  document.addEventListener("click", (ev) => {
    const el = icono(ev);
    if (!el) return ocultar();
    ev.preventDefault();
    mostrar(el);
  });
  document.addEventListener("keydown", (ev) => ev.key === "Escape" && ocultar());
  addEventListener("scroll", ocultar, { passive: true });

  // Íconos de los textos fijos de la página: <span data-termino="kc"></span>
  document.querySelectorAll("[data-termino]").forEach((s) => (s.outerHTML = ayuda(s.dataset.termino)));
})();
