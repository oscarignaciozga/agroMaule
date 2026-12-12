"use strict";

const $ = (id) => document.getElementById(id);
let comunas = [];
let pronostico = null;
let consulta = 0; // evita que una respuesta antigua pise a una nueva

const nf = (v, d = 1) => v == null ? "s/d" : v.toLocaleString("es-CL", { maximumFractionDigits: d });
const fechaCorta = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("es-CL", { weekday: "short", day: "numeric", month: "short" });

async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

// Horas diurnas (07–20 h) aptas para pulverizar: viento, temperatura y lluvia bajo umbral
function horasAptas(datos, fecha) {
  const h = datos.hourly;
  let n = 0;
  h.time.forEach((t, i) => {
    const hora = Number(t.slice(11, 13));
    if (t.startsWith(fecha) && hora >= 7 && hora <= 20 &&
        h.wind_speed_10m[i] < 15 && h.temperature_2m[i] < 28 &&
        h.precipitation[i] === 0 && h.precipitation_probability[i] < 30) n++;
  });
  return n;
}

const FAENAS = {
  pulverizacion: {
    criterio: "Hora apta (07–20 h): viento < 15 km/h, temperatura < 28 °C, sin lluvia y probabilidad < 30 %. Verde: 6 horas o más; amarillo: 3 a 5; rojo: menos de 3.",
    favorable: "días favorables para pulverizar",
    evaluar(d, i, datos) {
      const n = horasAptas(datos, d.time[i]);
      return [n >= 6 ? "ok" : n >= 3 ? "medio" : "no", n + " h aptas"];
    },
  },
  riego: {
    criterio: "Déficit diario = ET₀ (evapotranspiración de referencia) menos lluvia. Rojo: 5 mm o más (regar es prioritario); amarillo: 2 a 5 mm; verde: menos de 2 mm.",
    favorable: "días con baja demanda de riego",
    evaluar(d, i) {
      const deficit = Math.max(0, d.et0_fao_evapotranspiration[i] - d.precipitation_sum[i]);
      return [deficit >= 5 ? "no" : deficit >= 2 ? "medio" : "ok", "déficit " + nf(deficit) + " mm"];
    },
  },
  cosecha: {
    criterio: "Verde: sin lluvia relevante (< 1 mm, probabilidad < 30 %) y máxima ≤ 30 °C. Amarillo: probabilidad 30–60 % o máxima sobre 30 °C. Rojo: 1 mm o más, o probabilidad > 60 %.",
    favorable: "días favorables para cosechar",
    evaluar(d, i) {
      const mm = d.precipitation_sum[i], p = d.precipitation_probability_max[i], max = d.temperature_2m_max[i];
      if (mm >= 1 || p > 60) return ["no", "riesgo de lluvia"];
      if (p >= 30) return ["medio", "posible lluvia"];
      if (max > 30) return ["medio", "calor: " + nf(max) + " °C"];
      return ["ok", "tiempo seco"];
    },
  },
};

const ETIQUETA = { ok: "Favorable", medio: "Precaución", no: "Desfavorable" };
const ETIQUETA_RIEGO = { ok: "Demanda baja", medio: "Demanda media", no: "Regar" };

function tarjeta(titulo, valor, detalle = "") {
  return `<div class="tarjeta"><small>${titulo}</small><b>${valor}</b><small>${detalle}</small></div>`;
}

function pintar() {
  if (!pronostico) return;
  const clave = $("faena").value, faena = FAENAS[clave], d = pronostico.daily, c = pronostico.current;
  const etiquetas = clave === "riego" ? ETIQUETA_RIEGO : ETIQUETA;

  $("actual").innerHTML =
    tarjeta("Temperatura", nf(c.temperature_2m) + " °C") +
    tarjeta("Humedad relativa", nf(c.relative_humidity_2m, 0) + " %") +
    tarjeta("Viento", nf(c.wind_speed_10m) + " km/h") +
    tarjeta("Precipitación", nf(c.precipitation) + " mm");

  const res = d.time.map((_, i) => faena.evaluar(d, i, pronostico));
  $("criterio").textContent = faena.criterio;
  $("dias").innerHTML = res.map(([nivel, detalle], i) =>
    `<div class="dia ${nivel}"><strong>${fechaCorta(d.time[i])}</strong>${etiquetas[nivel]}<br><small>${detalle}</small></div>`).join("");

  const buenos = d.time.filter((_, i) => res[i][0] === "ok").map(fechaCorta);
  const alertas = [];
  const heladas = d.time.filter((_, i) => d.temperature_2m_min[i] <= 2).map(fechaCorta);
  const calor = d.time.filter((_, i) => d.temperature_2m_max[i] >= 32).map(fechaCorta);
  if (heladas.length) alertas.push("Riesgo de helada (mín ≤ 2 °C): " + heladas.join(", ") + ".");
  if (calor.length) alertas.push("Calor extremo (máx ≥ 32 °C): " + calor.join(", ") + ".");
  $("resumen").textContent =
    `${buenos.length} de 7 ${faena.favorable}${buenos.length ? ": " + buenos.join(", ") : ""}. ${alertas.join(" ")}`;

  $("tabla").innerHTML = d.time.map((t, i) => `<tr><td>${fechaCorta(t)}</td>
    <td>${nf(d.temperature_2m_min[i])}</td><td>${nf(d.temperature_2m_max[i])}</td>
    <td>${nf(d.precipitation_sum[i])}</td><td>${nf(d.precipitation_probability_max[i], 0)} %</td>
    <td>${nf(d.wind_speed_10m_max[i])}</td><td>${nf(d.et0_fao_evapotranspiration[i])}</td></tr>`).join("");
}

function limpiar() {
  pronostico = null;
  ["actual", "dias", "tabla"].forEach((id) => $(id).innerHTML = "");
  $("resumen").textContent = "";
}

async function cargarClima() {
  const mia = ++consulta;
  const c = comunas[$("comuna").value];
  if (!c) return;
  limpiar();
  $("actualizar").disabled = true;
  $("estado").className = "estado";
  $("estado").textContent = "Consultando pronóstico para " + c.comuna + "…";
  $("ficha-comuna").textContent =
    `Provincia de ${c.provincia} · ${nf(c.poblacion_2024, 0)} habitantes (Censo 2024) · ${nf(c.superficie_km2)} km² · lat ${c.latitud}, lon ${c.longitud}`;

  const params = new URLSearchParams({
    latitude: c.latitud,
    longitude: c.longitud,
    timezone: "America/Santiago",
    current: "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation",
    hourly: "temperature_2m,precipitation,precipitation_probability,wind_speed_10m",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,et0_fao_evapotranspiration",
  });

  try {
    const datos = await getJSON("https://api.open-meteo.com/v1/forecast?" + params);
    if (mia !== consulta) return;
    pronostico = datos;
    pintar();
    $("estado").textContent = `Datos de ${c.comuna} medidos/pronosticados a las ${datos.current.time.replace("T", " ")} (hora de Chile). Consultado: ${new Date().toLocaleString("es-CL")}`;
  } catch (e) {
    if (mia !== consulta) return;
    $("estado").className = "estado error";
    $("estado").textContent = "No se pudo obtener el pronóstico (" + e.message + "). Revisa tu conexión y presiona «Actualizar datos».";
  } finally {
    if (mia === consulta) $("actualizar").disabled = false;
  }
}

async function cargarIndicadores() {
  $("estado-ind").className = "nota";
  $("estado-ind").textContent = "Consultando mindicador.cl…";
  try {
    const d = await getJSON("https://mindicador.cl/api");
    $("indicadores").innerHTML = ["dolar", "euro", "uf", "utm"].map((k) =>
      tarjeta(d[k].nombre, "$" + nf(d[k].valor, 2), "al " + new Date(d[k].fecha).toLocaleDateString("es-CL", { timeZone: "America/Santiago" }))).join("");
    $("estado-ind").textContent = "Valores en pesos chilenos. El dólar afecta el precio de fertilizantes y agroquímicos importados.";
  } catch (e) {
    $("indicadores").innerHTML = "";
    $("estado-ind").className = "nota error";
    $("estado-ind").textContent = "No se pudieron obtener los indicadores (" + e.message + "). Presiona «Actualizar datos».";
  }
}

async function iniciar() {
  cargarIndicadores();
  try {
    const d = await getJSON("data/comunas_maule.json");
    comunas = [...d.comunas].sort((a, b) => a.comuna.localeCompare(b.comuna, "es"));
    $("comuna").innerHTML = comunas.map((c, i) => `<option value="${i}">${c.comuna}</option>`).join("");
    $("comuna").value = comunas.findIndex((c) => c.comuna === "Talca");
    $("comuna").disabled = false;
    $("fecha-scraping").textContent = d.extraido.split("-").reverse().join("-");
    cargarClima();
  } catch (e) {
    $("estado").className = "estado error";
    $("estado").textContent = "No se pudo cargar la lista de comunas (" + e.message + "). Recarga la página.";
  }
}

$("comuna").addEventListener("change", cargarClima);
$("faena").addEventListener("change", pintar);
$("actualizar").addEventListener("click", () => {
  if (!comunas.length) return iniciar();
  cargarClima();
  cargarIndicadores();
});

iniciar();
