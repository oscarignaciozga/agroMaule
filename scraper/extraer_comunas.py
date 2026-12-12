"""Extrae las comunas de la Región del Maule desde Wikipedia (CC BY-SA 4.0).

Una sola petición a una página pública. Uso:
    pip install requests beautifulsoup4
    python3 scraper/extraer_comunas.py
"""
import csv
import json
import re
from datetime import date
from pathlib import Path

import requests
from bs4 import BeautifulSoup

URL = "https://es.wikipedia.org/wiki/Anexo:Comunas_de_Chile"
DATA = Path(__file__).resolve().parent.parent / "data"


def numero(texto):
    """'1.073,8' -> 1073.8 ; '232 131' -> 232131 ; '956.8' -> 956.8"""
    t = re.sub(r"\s", "", texto)
    if "," in t:
        t = t.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(\.\d{3})+", t):
        t = t.replace(".", "")
    return float(t)


def grados(texto):
    """'-35°25'22.8"' -> -35.423 (grados decimales)"""
    partes = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", texto)]
    partes += [0] * (3 - len(partes))
    valor = partes[0] + partes[1] / 60 + partes[2] / 3600
    return round(-valor if texto.strip().startswith(("-", "−")) else valor, 4)


def main():
    r = requests.get(URL, headers={"User-Agent": "laboratorio-educativo/1.0"}, timeout=30)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, "html.parser")

    comunas = []
    for fila in soup.select("table.wikitable tr"):
        c = [x.get_text(" ", strip=True) for x in fila.find_all(["th", "td"])]
        # El código CUT de la Región del Maule comienza con 07
        if len(c) < 12 or not c[0].startswith("07"):
            continue
        comunas.append({
            "codigo": c[0],
            "comuna": c[1],
            "provincia": c[3],
            "superficie_km2": numero(c[5]),
            "poblacion_2024": int(numero(c[6])),
            "latitud": grados(c[10]),
            "longitud": grados(c[11]),
        })

    if len(comunas) != 30:
        raise SystemExit(f"Se esperaban 30 comunas y se obtuvieron {len(comunas)}: revisar la página")

    # Validación: las coordenadas deben caer dentro de la Región del Maule
    for x in comunas:
        if not (-36.6 < x["latitud"] < -34.6 and -72.9 < x["longitud"] < -70.3):
            raise SystemExit(f"Coordenadas fuera de rango en {x['comuna']}: {x['latitud']}, {x['longitud']}")

    DATA.mkdir(exist_ok=True)
    with open(DATA / "comunas_maule.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=comunas[0].keys())
        w.writeheader()
        w.writerows(comunas)
    salida = {"fuente": URL, "licencia": "CC BY-SA 4.0", "extraido": date.today().isoformat(), "comunas": comunas}
    (DATA / "comunas_maule.json").write_text(json.dumps(salida, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(comunas)} comunas guardadas en {DATA}")


if __name__ == "__main__":
    main()
