"""Рисует иконки расширения из той же геометрии, что и icons/icon.svg.

Запуск из корня проекта: python scripts/make_icons.py
Нужен Pillow; размер мастера 2048 px, затем уменьшение с LANCZOS.
"""

from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "icons"
SCALE = 4
SIZE = 512

CORAL = (255, 0, 51, 255)
CREAM = (250, 245, 232, 255)
INK = (25, 26, 22, 255)


def scaled_box(box):
    return tuple(int(round(value * SCALE)) for value in box)


def draw_master():
    image = Image.new("RGBA", (SIZE * SCALE, SIZE * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    draw.rounded_rectangle(scaled_box((0, 0, 512, 512)), radius=118 * SCALE, fill=CORAL)

    tail = [(170, 323), (142, 448), (288, 350)]
    draw.polygon([(x * SCALE, y * SCALE) for x, y in tail], fill=CREAM)

    draw.rounded_rectangle(scaled_box((92, 110, 420, 362)), radius=92 * SCALE, fill=CREAM)

    for box in ((177, 199, 211, 271), (239, 164, 273, 306), (301, 185, 335, 285)):
        draw.rounded_rectangle(scaled_box(box), radius=17 * SCALE, fill=INK)

    return image


def main():
    ICONS.mkdir(parents=True, exist_ok=True)
    master = draw_master()
    for size in (128, 48, 32, 16):
        # Chrome Web Store recommends 16 px of transparent padding on each side.
        art_size = 96 if size == 128 else size
        art = master.resize((art_size, art_size), Image.Resampling.LANCZOS)
        icon = Image.new("RGBA", (size, size))
        inset = (size - art_size) // 2
        icon.paste(art, (inset, inset))
        icon.save(ICONS / f"icon{size}.png", optimize=True)
        print(f"icons/icon{size}.png")


if __name__ == "__main__":
    main()
