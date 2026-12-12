"use strict";

const $ = (id) => document.getElementById(id);
let comunas = [];
const CAPITALES = { "O'Higgins": "Rancagua", "Maule": "Talca", "Ñuble": "Chillán", "Biobío": "Concepción" };
let pronostico = null;
let diaElegido = null; // fecha cuyo detalle horario está abierto
let consulta = 0; // evita que una respuesta antigua pise a una nueva

const nf = (v, d = 1) => v == null ? "s/d" : v.toLocaleString("es-CL", { maximumFractionDigits: d });
const fechaCorta = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("es-CL", { weekday: "short", day: "numeric", month: "short" });

async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

// Criterios por hora de cada faena: devuelven los motivos por los que una hora NO sirve
const HORARIO = {
  pulverizacion: {
    desde: 7, hasta: 20,
    nota: "Hora apta: viento < 15 km/h, temperatura < 28 °C, sin lluvia y probabilidad < 30 %.",
    motivos: (x) => [x.viento >= 15 && "viento", x.temp >= 28 && "calor", (x.lluvia > 0 || x.prob >= 30) && "lluvia"],
  },
  riego: {
    desde: 5, hasta: 22,
    nota: "Hora apta para regar con menos pérdidas: temperatura < 22 °C, viento < 15 km/h y sin lluvia. Solo conviene si el día muestra déficit.",
    motivos: (x) => [x.viento >= 15 && "viento", x.temp >= 22 && "evaporación", x.lluvia > 0 && "lluvia"],
  },
  cosecha: {
    desde: 7, hasta: 20,
    nota: "Hora apta: sin lluvia, probabilidad < 30 % y temperatura ≤ 30 °C.",
    motivos: (x) => [(x.lluvia > 0 || x.prob >= 30) && "lluvia", x.temp > 30 && "calor"],
  },
};

// Evalúa cada hora de una fecha; las horas ya transcurridas de hoy no se recomiendan
function horasDelDia(clave, datos, fecha) {
  const h = datos.hourly, regla = HORARIO[clave], ahora = datos.current.time.slice(0, 13);
  const horas = [];
  h.time.forEach((t, i) => {
    const hora = Number(t.slice(11, 13));
    if (!t.startsWith(fecha) || hora < regla.desde || hora > regla.hasta) return;
    const x = { hora, temp: h.temperature_2m[i], viento: h.wind_speed_10m[i], lluvia: h.precipitation[i], prob: h.precipitation_probability[i] };
    x.pasada = t.slice(0, 13) < ahora;
    x.motivos = regla.motivos(x).filter(Boolean);
    x.apta = !x.pasada && x.motivos.length === 0;
    horas.push(x);
  });
  return horas;
}

const reloj = (h) => String(h).padStart(2, "0") + ":00";

// Une horas aptas consecutivas en tramos: [8, 9, 10] -> "08:00 a 11:00"
function tramos(horas) {
  const res = [];
  horas.filter((x) => x.apta).forEach(({ hora }) => {
    const u = res[res.length - 1];
    if (u && u[1] === hora) u[1] = hora + 1;
    else res.push([hora, hora + 1]);
  });
  return res.map(([a, b]) => `${reloj(a)} a ${reloj(b)}`);
}

const FAENAS = {
  pulverizacion: {
    criterio: "Hora apta (07–20 h): viento < 15 km/h, temperatura < 28 °C, sin lluvia y probabilidad < 30 %. Verde: 6 horas o más; amarillo: 3 a 5; rojo: menos de 3.",
    favorable: "días favorables para pulverizar",
    evaluar(d, i, datos) {
      const n = horasDelDia("pulverizacion", datos, d.time[i]).filter((x) => x.apta).length;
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

const SEMANA_1 = `<div class="semana"><h3>Días 1 a 7 · Pronóstico <span class="muestra"></span></h3>
  <p><b>Línea continua.</b> Sirve para programar la faena. Mientras más cercano el día, más confiable: revísalo de nuevo antes de salir a terreno.</p></div>`;
const SEMANA_2 = `<div class="semana tendencia"><h3>Días 8 a 14 · Solo tendencia <span class="muestra"></span></h3>
  <p><b>Línea punteada. ¿Por qué?</b> A más de una semana, pequeñas diferencias en la atmósfera crecen y el pronóstico puede cambiar mucho de un día a otro.</p>
  <p><b>Qué implica:</b> úsalo para anticiparte (revisar insumos, equipos y disponibilidad de personal), pero no para fijar la fecha, contratar cuadrillas ni decidir una aplicación. Un día verde hoy puede aparecer rojo cuando se acerque.</p></div>`;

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
  $("criterio").innerHTML = faena.criterio.replace("Déficit diario", "Déficit diario " + ayuda("deficit")).replace("ET₀", "ET₀ " + ayuda("eto"));
  $("dias").innerHTML = res.map(([nivel, detalle], i) =>
    (i === 0 ? SEMANA_1 : i === 7 ? SEMANA_2 : "") +
    `<button type="button" class="dia ${nivel}${i >= 7 ? " lejano" : ""}" data-fecha="${d.time[i]}" aria-pressed="${d.time[i] === diaElegido}"><strong>${fechaCorta(d.time[i])}</strong>${etiquetas[nivel]}<br><small>${detalle}</small><span class="avisos">${iconosDia(pronostico, d.time[i])}</span></button>`).join("");
  pintarDetalle();

  const buenos = d.time.filter((_, i) => res[i][0] === "ok").map(fechaCorta);
  $("resumen").textContent =
    `${buenos.length} de ${d.time.length} ${faena.favorable}${buenos.length ? ": " + buenos.join(", ") : ""}.`;

  $("tabla").innerHTML = d.time.map((t, i) => `<tr><td>${fechaCorta(t)}</td>
    <td>${nf(d.temperature_2m_min[i])}</td><td>${nf(d.temperature_2m_max[i])}</td>
    <td>${nf(d.precipitation_sum[i])}</td><td>${nf(d.precipitation_probability_max[i], 0)} %</td>
    <td>${nf(d.wind_speed_10m_max[i])}</td><td>${nf(d.et0_fao_evapotranspiration[i])}</td></tr>`).join("");
}

function pintarDetalle() {
  const caja = $("detalle");
  if (!pronostico || !pronostico.daily.time.includes(diaElegido)) {
    caja.hidden = true;
    return;
  }
  const clave = $("faena").value, horas = horasDelDia(clave, pronostico, diaElegido), rangos = tramos(horas);
  caja.hidden = false;
  caja.innerHTML = `<h3>Horario recomendado · ${fechaCorta(diaElegido)}</h3>
    <p class="resumen">${rangos.length ? rangos.join(" · ") : "No hay horas recomendadas este día."}</p>
    <p class="nota">${HORARIO[clave].nota}</p>
    <div class="horas">${horas.map((x) => `<div class="hora ${x.apta ? "ok" : x.pasada ? "pasada" : "no"}">
      <strong>${reloj(x.hora)}</strong>${x.apta ? "✓ apta" : x.pasada ? "ya pasó" : "✗ " + x.motivos.join(", ")}
      <small>${nf(x.temp)} °C · ${nf(x.viento)} km/h · ${nf(x.prob, 0)} %</small></div>`).join("")}</div>
    <p class="nota">En cada hora: temperatura · viento · probabilidad de lluvia.</p>`;
}

function limpiar() {
  pronostico = null;
  document.dispatchEvent(new Event("pronostico"));
  ["actual", "dias", "tabla"].forEach((id) => $(id).innerHTML = "");
  $("detalle").hidden = true;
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
    `Región: ${c.region} · Provincia de ${c.provincia} · ${nf(c.poblacion_2024, 0)} habitantes (Censo 2024) · ${nf(c.superficie_km2)} km² · lat ${c.latitud}, lon ${c.longitud}`;

  const params = new URLSearchParams({
    latitude: c.latitud,
    longitude: c.longitud,
    timezone: "America/Santiago",
    forecast_days: 14,
    current: "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation",
    hourly: "temperature_2m,precipitation,precipitation_probability,wind_speed_10m,weather_code,cape",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration",
  });

  try {
    const datos = await getJSON("https://api.open-meteo.com/v1/forecast?" + params);
    if (mia !== consulta) return;
    pronostico = datos;
    pintar();
    document.dispatchEvent(new Event("pronostico"));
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
      tarjeta(d[k].nombre + (k === "uf" || k === "utm" ? " " + ayuda(k) : ""), "$" + nf(d[k].valor, 2), "al " + new Date(d[k].fecha).toLocaleDateString("es-CL", { timeZone: "America/Santiago" }))).join("");
    $("estado-ind").textContent = "Valores en pesos chilenos. El dólar afecta el precio de fertilizantes y agroquímicos importados.";
  } catch (e) {
    $("indicadores").innerHTML = "";
    $("estado-ind").className = "nota error";
    $("estado-ind").textContent = "No se pudieron obtener los indicadores (" + e.message + "). Presiona «Actualizar datos».";
  }
}

// Muestra solo las comunas de la región elegida y selecciona su capital regional
function listarComunas() {
  const region = $("region").value;
  $("comuna").innerHTML = comunas.map((c, i) => c.region === region ? `<option value="${i}">${c.comuna}</option>` : "").join("");
  $("comuna").value = comunas.findIndex((c) => c.comuna === CAPITALES[region]);
  $("comuna").disabled = false;
}

async function iniciar() {
  cargarIndicadores();
  try {
    const d = await getJSON("data/comunas.json?v=2");
    comunas = [...d.comunas].sort((a, b) => a.comuna.localeCompare(b.comuna, "es"));
    $("region").innerHTML = Object.keys(CAPITALES).map((r) => `<option>${r}</option>`).join("");
    $("region").value = "Maule";
    $("region").disabled = false;
    listarComunas();
    $("fecha-scraping").textContent = d.extraido.split("-").reverse().join("-");
    cargarClima();
  } catch (e) {
    $("estado").className = "estado error";
    $("estado").textContent = "No se pudo cargar la lista de comunas (" + e.message + "). Recarga la página.";
  }
}

$("region").addEventListener("change", () => { listarComunas(); cargarClima(); });
$("comuna").addEventListener("change", cargarClima);
$("faena").addEventListener("change", pintar);
$("dias").addEventListener("click", (ev) => {
  const boton = ev.target.closest(".dia");
  if (!boton) return;
  diaElegido = boton.dataset.fecha === diaElegido ? null : boton.dataset.fecha;
  pintar();
  $("dias").querySelector(`[data-fecha="${boton.dataset.fecha}"]`).focus({ preventScroll: true });
  if (diaElegido) $("detalle").scrollIntoView({ behavior: "smooth", block: "nearest" });
});
$("actualizar").addEventListener("click", () => {
  if (!comunas.length) return iniciar();
  cargarClima();
  cargarIndicadores();
});

iniciar();
