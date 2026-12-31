"""Gera as fotografias verdes da parede de papel do topo (site/img/parede/).

Uso: python3 scripts/identidade/fotos_parede.py   (precisa do Pillow)
"""
from pathlib import Path

from PIL import Image, ImageOps

SITE = Path(__file__).resolve().parents[2] / "site"
OUTPUT_FOLDER = SITE / "img" / "parede"
SOURCES = {
    "equipa": SITE / "img" / "servicos" / "academy-1200.webp",
    "consultor": SITE / "img" / "servicos" / "comercial-1200.webp",
    "balcao": SITE / "img" / "servicos" / "marketing-1200.webp",
    "nutricao": SITE / "img" / "servicos" / "nutricao-1200.webp",
    "linear": SITE / "img" / "grupo-1200.webp",
}
SHADOW, MIDTONE, HIGHLIGHT = "#00301f", "#1f8761", "#8fd9b9"
WEBP_QUALITY = 72


def tint_green(photo: Image.Image) -> Image.Image:
    grayscale = ImageOps.autocontrast(ImageOps.grayscale(photo), cutoff=1)
    return ImageOps.colorize(grayscale, black=SHADOW, mid=MIDTONE, white=HIGHLIGHT)


def main() -> None:
    OUTPUT_FOLDER.mkdir(parents=True, exist_ok=True)
    for name, source in SOURCES.items():
        with Image.open(source) as photo:
            tint_green(photo).save(OUTPUT_FOLDER / f"{name}.webp", quality=WEBP_QUALITY)


if __name__ == "__main__":
    main()
