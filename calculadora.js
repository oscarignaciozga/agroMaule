"use strict";

// Kc de etapa media: FAO Riego y Drenaje 56, tabla 12.
// Mojamiento (L/ha), producción (t/ha) y cosecha (kg por persona al día) son ejemplos editables.
const CULTIVOS = {
  "Manzano": { kc: 0.95, mojamiento: 1500, produccion: 45, cosecha: 1500 },
  "Cerezo": { kc: 0.95, mojamiento: 1500, produccion: 12, cosecha: 200 },
  "Vid de mesa": { kc: 0.85, mojamiento: 1000, produccion: 20, cosecha: 500 },
  "Vid vinífera": { kc: 0.7, mojamiento: 600, produccion: 12, cosecha: 1000 },
  "Kiwi": { kc: 1.05, mojamiento: 1500, produccion: 30, cosecha: 1200 },
  "Arándano": { kc: 1.05, mojamiento: 800, produccion: 12, cosecha: 80 },
  "Nogal": { kc: 1.1, mojamiento: 1500, produccion: 5, cosecha: 500 },
  "Maíz grano": { kc: 1.2, mojamiento: 200, produccion: 13, mecanizada: true },
  "Trigo": { kc: 1.15, mojamiento: 200, produccion: 7, mecanizada: true },
  "Arroz": { kc: 1.2, mojamiento: 200, produccion: 6.5, mecanizada: true },
  "Papa": { kc: 1.15, mojamiento: 400, produccion: 30, cosecha: 1000 },
  "Tomate": { kc: 1.15, mojamiento: 600, produccion: 80, cosecha: 1500 },
  "Remolacha": { kc: 1.2, mojamiento: 300, produccion: 100, mecanizada: true },
};
const SISTEMAS = { "Goteo": 90, "Aspersión": 75, "Surco": 50 };

const numero = (id) => Math.max(0, Number($(id).value) || 0);

// Redondea hacia arriba (estanques, jornadas, personas) sin devolver -0
const entero = (v) => v > 0 ? Math.ceil(v - 1e-9) : 0;

function cargarCultivo() {
  const c = CULTIVOS[$("cultivo").value];
  $("kc").value = c.kc;
  $("mojamiento").value = c.mojamiento;
  $("produccion").value = c.produccion;
  $("rend-cosecha").value = c.cosecha || "";
  $("rend-cosecha").disabled = Boolean(c.mecanizada);
}

function calcularRiego(ha) {
  if (!pronostico) {
    $("res-riego").innerHTML = "";
    $("nota-riego").textContent = "Esperando el pronóstico de la comuna seleccionada…";
    return;
  }
  const d = pronostico.daily;
  const suma = (lista) => lista.reduce((t, v) => t + (v || 0), 0);
  const eto = suma(d.et0_fao_evapotranspiration.slice(0, 7)), lluvia = suma(d.precipitation_sum.slice(0, 7)); // el riego se calcula a una semana
  const etc = eto * numero("kc");
  const neta = Math.max(0, etc - 0.8 * lluvia); // se aprovecha el 80 % de la lluvia
  const eficiencia = Math.min(100, numero("eficiencia")) / 100;
  const bruta = eficiencia ? neta / eficiencia : 0;
  const m3 = bruta * 10 * ha; // 1 mm sobre 1 ha = 10 m³
  $("res-riego").innerHTML =
    tarjeta("Demanda del cultivo " + ayuda("demanda"), nf(etc) + " mm", `ET₀ ${nf(eto)} mm × Kc`) +
    tarjeta("Lámina a aplicar " + ayuda("lamina"), nf(bruta) + " mm", `lluvia prevista ${nf(lluvia)} mm`) +
    tarjeta("Agua para la semana", nf(m3, 0) + " m³", `en ${nf(ha)} ha`) +
    tarjeta("Promedio diario", nf(m3 / 7, 0) + " m³", "por día");
  $("nota-riego").textContent = `Comuna: ${comunas[$("comuna").value].comuna}. ${ha && !neta ? "La lluvia prevista cubre la demanda de la semana. " : ""}No considera el agua ya almacenada en el suelo, el escurrimiento de lluvias intensas ni la etapa del cultivo.`;
}

function calcularQuimico(ha) {
  const moj = numero("mojamiento"), dosis = numero("dosis"), estanque = numero("estanque");
  const mezcla = moj * ha, porHa = $("unidad").value === "ha";
  // Dosis por 100 L: cc o g -> L o kg
  const producto = porHa ? dosis * ha : (dosis * mezcla / 100) / 1000;
  const cargas = estanque ? mezcla / estanque : 0;
  const porCarga = cargas ? producto / cargas : 0;
  const falta = !dosis;
  $("res-quimico").innerHTML =
    tarjeta("Mezcla total", nf(mezcla, 0) + " L", `${nf(moj, 0)} L/ha × ${nf(ha)} ha`) +
    tarjeta("Producto comercial", falta ? "—" : nf(producto, 2) + " L o kg", falta ? "ingresa la dosis" : "total a comprar o preparar") +
    tarjeta("Estanques", nf(entero(cargas), 0), `${nf(cargas, 1)} cargas de ${nf(estanque, 0)} L`) +
    tarjeta("Producto por estanque lleno", falta || !cargas ? "—" : nf(porCarga, 2) + " L o kg", "");
}

function calcularMano(ha) {
  const rendApl = numero("rend-aplicacion"), rendCos = numero("rend-cosecha"), valor = numero("jornada");
  const mecanizada = Boolean(CULTIVOS[$("cultivo").value].mecanizada);
  const kilos = numero("produccion") * 1000 * ha;
  const aplicacion = rendApl ? ha / rendApl : 0;
  const cosecha = !mecanizada && rendCos ? kilos / rendCos : 0;
  const costo = (j) => valor ? "$" + nf(j * valor, 0) : "";
  $("res-mano").innerHTML =
    tarjeta("Una aplicación " + ayuda("jornada"), nf(aplicacion) + " jornadas", costo(aplicacion)) +
    tarjeta("Cosecha", mecanizada ? "Mecanizada" : nf(entero(cosecha), 0) + " jornadas", mecanizada ? "no se estima mano de obra" : costo(cosecha)) +
    tarjeta("Producción estimada", nf(kilos / 1000) + " t", "") +
    tarjeta("Cuadrilla para cosechar en 10 días", mecanizada ? "—" : nf(entero(cosecha / 10), 0) + " personas", "");
  $("nota-mano").textContent = "Una jornada es el trabajo de una persona en un día. Los rendimientos varían con la variedad, la edad del huerto y el sistema de conducción.";
}

function calcular() {
  const ha = numero("hectareas");
  calcularRiego(ha);
  calcularQuimico(ha);
  calcularMano(ha);
}

function abrirPestana(nombre) {
  ["monitor", "calculadora"].forEach((n) => {
    $("panel-" + n).hidden = n !== nombre;
    $("tab-" + n).setAttribute("aria-selected", n === nombre);
  });
  $("campo-faena").hidden = nombre !== "monitor";
}

$("cultivo").innerHTML = Object.keys(CULTIVOS).map((c) => `<option>${c}</option>`).join("");
$("sistema").innerHTML = Object.keys(SISTEMAS).map((s) => `<option>${s}</option>`).join("");
$("eficiencia").value = SISTEMAS[$("sistema").value];
cargarCultivo();

$("cultivo").addEventListener("change", () => { cargarCultivo(); calcular(); });
$("sistema").addEventListener("change", () => { $("eficiencia").value = SISTEMAS[$("sistema").value]; calcular(); });
$("panel-calculadora").addEventListener("input", calcular);
$("calc").addEventListener("submit", (ev) => ev.preventDefault());

// Solo se muestran los campos y resultados del cálculo elegido
document.querySelectorAll("[data-calculo]").forEach((boton) => boton.addEventListener("click", () => {
  document.querySelectorAll("[data-calculo]").forEach((b) => {
    b.setAttribute("aria-pressed", b === boton);
    $("calculo-" + b.dataset.calculo).hidden = b !== boton;
  });
}));
// La dirección (app.html#calculadora) decide qué pestaña se abre, para poder enlazarla desde la portada
const pestanaDeLaDireccion = () => location.hash === "#calculadora" ? "calculadora" : "monitor";
["monitor", "calculadora"].forEach((n) => $("tab-" + n).addEventListener("click", () => {
  history.replaceState(null, "", "#" + n);
  abrirPestana(n);
}));
window.addEventListener("hashchange", () => abrirPestana(pestanaDeLaDireccion()));
abrirPestana(pestanaDeLaDireccion());
document.addEventListener("pronostico", calcular);
calcular();
