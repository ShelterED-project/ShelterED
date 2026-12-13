"""Перевірка OCR фото зошита різними моделями API. Запуск у контейнері AI-сервісу:

    docker cp yabluka-pravylno.jpg sheltered-ai:/tmp/photo.jpg
    docker cp ocr_test.py sheltered-ai:/tmp/ocr_test.py
    docker exec sheltered-ai python /tmp/ocr_test.py /tmp/photo.jpg
"""

import base64
import sys
import time
from io import BytesIO

from PIL import Image

sys.path.insert(0, "/srv")  # код сервісу в контейнері
from app.llm import _get_client  # noqa: E402

PROMPT = (
    "Перепиши дослівно весь рукописний текст, числа й формули з цієї фотографії зошита, "
    "рядок за рядком. Нічого не пояснюй і не розв'язуй — лише текст із фото."
)
MODELS = ["rukopys-ocr", "MamayLM-Gemma-3-27B-IT-v2.0", "LapaLLM-Gemma-3-12B-instruct"]


def encode(path: str, size: int) -> str:
    with Image.open(path) as img:
        img = img.convert("RGB")
        img.thumbnail((size, size))
        buf = BytesIO()
        img.save(buf, format="JPEG", quality=85)
    return base64.b64encode(buf.getvalue()).decode()


def ask(model: str, b64: str, with_prompt: bool = True) -> str:
    content = [{"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}}]
    if with_prompt:
        content.insert(0, {"type": "text", "text": PROMPT})
    r = _get_client().chat.completions.create(
        model=model,
        messages=[{"role": "user", "content": content}],
        temperature=0.0,
        max_tokens=400,
        timeout=60,
    )
    return r.choices[0].message.content or ""


def main() -> None:
    path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/photo.jpg"
    cases = [(m, 800, True) for m in MODELS] + [("rukopys-ocr", 1600, True), ("rukopys-ocr", 800, False)]
    for model, size, with_prompt in cases:
        label = f"{model} | {size}px | {'з промптом' if with_prompt else 'лише фото'}"
        t = time.time()
        try:
            text = ask(model, encode(path, size), with_prompt)
            print(f"\n=== {label} ({time.time() - t:.1f} c)\n{text[:500]!r}")
        except Exception as e:  # noqa: BLE001
            print(f"\n=== {label} — ПОМИЛКА: {e}")


if __name__ == "__main__":
    main()
