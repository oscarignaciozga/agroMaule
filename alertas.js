"use strict";

// Umbrales referenciales de alerta. "grave" marca el nivel más alto.
const imagen = (archivo) => `<img class="icono" src="iconos/alerta-${archivo}.svg" alt="">`;

const ALERTAS = {
  granizo: {
    nombre: "Posible granizo",
    icono: imagen("granizo"),
    criterio: "tormenta eléctrica pronosticada, o energía convectiva (CAPE) ≥ 500 J/kg con lluvia",
    consejo: "Revisa mallas antigranizo y el seguro; evita labores a campo abierto.",
  },
  escarcha: {
    nombre: "Escarcha o helada",
    icono: imagen("escarcha"),
    criterio: "mínima ≤ 2 °C (grave: ≤ 0 °C)",
    consejo: "Activa el control de heladas y protege brotes, flores y frutos.",
  },
  viento: {
    nombre: "Viento fuerte",
    icono: imagen("viento-tempestuoso"),
    criterio: "ráfagas ≥ 50 km/h (grave: ≥ 70 km/h)",
    consejo: "Suspende pulverizaciones y asegura estructuras, mallas y bins.",
  },
  lluvia: {
    nombre: "Lluvia excesiva",
    icono: imagen("lluvia-excesiva"),
    criterio: "20 mm o más en el día, o 10 mm en una hora (grave: 50 mm en el día)",
    consejo: "Revisa drenajes, detén el riego y posterga cosecha y aplicaciones.",
  },
  calor: {
    nombre: "Calor excesivo",
    icono: imagen("calor-excesivo"),
    criterio: "máxima ≥ 32 °C (grave: ≥ 36 °C)",
    consejo: "Adelanta las faenas a la mañana, asegura agua y sombra al personal y revisa el riego.",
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
  const max = d.temperature_2m_max[i];
  if (max >= 32) res.push({ tipo: "calor", grave: max >= 36, dato: "máx " + nf(max) + " °C" });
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
  caja.innerHTML = `<h2>Alertas a 14 días</h2>
    ${activas.length ? `<div class="alertas">${tarjetas}</div>` : '<p class="sin-alertas">Sin alertas de granizo, escarcha, viento fuerte, lluvia o calor excesivo.</p>'}
    <details class="nota"><summary>Criterios de las alertas</summary>
    <ul>${Object.values(ALERTAS).map((a) => `<li>${a.icono} <b>${a.nombre}:</b> ${a.criterio.replace("ráfagas", "ráfagas " + ayuda("rafaga")).replace("(CAPE)", "(CAPE) " + ayuda("cape")).replace("mínima", "mínima " + ayuda("escarcha"))}.</li>`).join("")}</ul>
    <p>Son umbrales referenciales y no reemplazan los avisos de la Dirección Meteorológica de Chile. El granizo es una estimación a partir de tormentas e inestabilidad: no todos los modelos lo predicen directamente.</p></details>`;
}

document.addEventListener("pronostico", pintarAlertas);
