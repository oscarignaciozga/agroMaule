# AgroMaule · Monitor de faenas agrícolas

Prototipo web (Laboratorio 1, Inteligencia Artificial para la Gestión, MBA UTalca) que apoya la decisión
de **qué días programar pulverización, riego o cosecha** en las 30 comunas de la Región del Maule.

- APIs: Open-Meteo (pronóstico) y mindicador.cl (indicadores). Sin credenciales.
- Scraping: `scraper/extraer_comunas.py` → `data/comunas_maule.csv` y `.json` (Wikipedia, CC BY-SA 4.0).
- Probar en local: `python3 -m http.server 8000` y abrir http://localhost:8000
- Desarrollado con apoyo de IA (Claude). Umbrales referenciales.
