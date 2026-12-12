# AgroVentana · Monitor de faenas agrícolas

Prototipo web (Laboratorio 1, Inteligencia Artificial para la Gestión, MBA UTalca) que apoya la decisión
de **qué días programar pulverización, riego o cosecha** en las comunas de O'Higgins, Maule, Ñuble y Biobío.

- APIs: Open-Meteo (pronóstico) y mindicador.cl (indicadores). Sin credenciales.
- Scraping: `scraper/extraer_comunas.py` → `data/comunas.csv` y `.json` (Wikipedia, CC BY-SA 4.0).
- Probar en local: `python3 -m http.server 8000` y abrir http://localhost:8000
- Desarrollado con apoyo de IA (Claude). Umbrales referenciales.
- Calculadora de riego (Kc FAO-56), producto químico y mano de obra: `calculadora.js`.
- `index.html` es la portada; `app.html` contiene el pronóstico y la calculadora.
- Alertas de granizo (estimado), escarcha, viento fuerte, lluvia y calor excesivo (íconos en `iconos/`): `alertas.js`.
- Íconos «?» con explicaciones en lenguaje simple: `ayuda.js`.
- Fondo ilustrado del banner: `banner-agromaule-fondo.svg`.
- Animaciones: solo CSS, sin librerías (`style.css`).
- Calculadora con un botón por cálculo (riego, agroquímico, mano de obra); íconos en `iconos/`.
