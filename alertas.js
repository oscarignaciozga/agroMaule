"use strict";

// Umbrales referenciales de alerta. "grave" marca el nivel más alto.
const svg = (trazos) => `<svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trazos}</svg>`;
const NUBE = '<path d="M7 15a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 8.5 3.5 3.5 0 0 1 17 15"/>';

const ALERTAS = {
  granizo: {
    nombre: "Posible granizo",
    icono: svg(NUBE + '<circle cx="8" cy="19" r="1.3"/><circle cx="12" cy="21" r="1.3"/><circle cx="16" cy="19" r="1.3"/>'),
    criterio: "tormenta eléctrica pronosticada, o energía convectiva (CAPE) ≥ 500 J/kg con lluvia",
    consejo: "Revisa mallas antigranizo y el seguro; evita labores a campo abierto.",
  },
  escarcha: {
    nombre: "Escarcha o helada",
    icono: svg('<path d="M12 2v20M3.5 7l17 10M3.5 17l17-10M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"/>'),
    criterio: "mínima ≤ 2 °C (grave: ≤ 0 °C)",
    consejo: "Activa el control de heladas y protege brotes, flores y frutos.",
  },
  viento: {
    nombre: "Viento fuerte",
    icono: svg('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.5 2.5 0 1 1-2.5 2.5"/>'),
    criterio: "ráfagas ≥ 50 km/h (grave: ≥ 70 km/h)",
    consejo: "Suspende pulverizaciones y asegura estructuras, mallas y bins.",
  },
  lluvia: {
    nombre: "Lluvia excesiva",
    icono: svg(NUBE + '<path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>'),
    criterio: "20 mm o más en el día, o 10 mm en una hora (grave: 50 mm en el día)",
    consejo: "Revisa drenajes, detén el riego y posterga cosecha y aplicaciones.",
  },
};

// Devuelve las alertas activas de una fecha del pronóstico
function alertasDia(datos, fecha) {
  const d = datos.daily, h = datos.hourly, i = d.time.indexOf(fecha);
  const horas = h.time.map((t, k) => [t, k]).filter(([t]) => t.startsWith(fecha)).map(([, k]) => k);
  const res = [];
  const tormenta = horas.some((k) => h.weather_code[k] >= 95);
  const convectivo = horas.some((k) => h.cape[k] >= 500 && h.precipitation[k] >= 0.5);
  if (tormenta || convectivo) {
    res.push({ tipo: "granizo", grave: horas.some((k) => h.weather_code[k] >= 96), dato: tormenta ? "tormenta eléctrica" : "nubes convectivas" });
  }
  const min = d.temperature_2m_min[i];
  if (min != null && min <= 2) res.push({ tipo: "escarcha", grave: min <= 0, dato: "mín " + nf(min) + " °C" });
  const rafaga = d.wind_gusts_10m_max[i];
  if (rafaga >= 50) res.push({ tipo: "viento", grave: rafaga >= 70, dato: "ráfagas " + nf(rafaga, 0) + " km/h" });
  const mm = d.precipitation_sum[i], maxHora = Math.max(0, ...horas.map((k) => h.precipitation[k] || 0));
  if (mm >= 20 || maxHora >= 10) res.push({ tipo: "lluvia", grave: mm >= 50, dato: nf(mm) + " mm" });
  return res;
}

const iconosDia = (datos, fecha) => alertasDia(datos, fecha)
  .map((a) => `<span class="aviso ${a.grave ? "grave" : ""}" title="${ALERTAS[a.tipo].nombre}: ${a.dato}">${ALERTAS[a.tipo].icono}<span class="oculto">${ALERTAS[a.tipo].nombre}</span></span>`)
  .join("");

function pintarAlertas() {
  const caja = $("alertas");
  if (!pronostico) {
    caja.innerHTML = "";
    return;
  }
  const porTipo = {};
  pronostico.daily.time.forEach((fecha) => alertasDia(pronostico, fecha).forEach((a) => (porTipo[a.tipo] ||= []).push({ ...a, fecha })));
  const activas = Object.keys(ALERTAS).filter((t) => porTipo[t]);
  const tarjetas = activas.map((t) => `<div class="alerta ${porTipo[t].some((a) => a.grave) ? "grave" : ""}">${ALERTAS[t].icono}
    <div><strong>${ALERTAS[t].nombre}</strong>
    <span>${porTipo[t].map((a) => `${fechaCorta(a.fecha)} (${a.dato})`).join(" · ")}</span>
    <small>${ALERTAS[t].consejo}</small></div></div>`).join("");
  caja.innerHTML = `<h2>Alertas a 7 días</h2>
    ${activas.length ? `<div class="alertas">${tarjetas}</div>` : '<p class="sin-alertas">Sin alertas de granizo, escarcha, viento fuerte ni lluvia excesiva.</p>'}
    <details class="nota"><summary>Criterios de las alertas</summary>
    <ul>${Object.values(ALERTAS).map((a) => `<li>${a.icono} <b>${a.nombre}:</b> ${a.criterio.replace("ráfagas", "ráfagas " + ayuda("rafaga")).replace("(CAPE)", "(CAPE) " + ayuda("cape")).replace("mínima", "mínima " + ayuda("escarcha"))}.</li>`).join("")}</ul>
    <p>Son umbrales referenciales y no reemplazan los avisos de la Dirección Meteorológica de Chile. El granizo es una estimación a partir de tormentas e inestabilidad: no todos los modelos lo predicen directamente.</p></details>`;
}

document.addEventListener("pronostico", pintarAlertas);
