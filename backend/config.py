import os
from pathlib import Path

from dotenv import load_dotenv


PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")


def _int_setting(name: str, default: int, minimum: int) -> int:
    value = int(os.getenv(name, str(default)))
    if value < minimum:
        raise ValueError(f"{name} must be at least {minimum}")
    return value


GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite").strip()
API_HOST = os.getenv("API_HOST", "127.0.0.1")
API_PORT = _int_setting("API_PORT", 8000, 1)
FRONTEND_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://127.0.0.1:5500,http://localhost:5500",
    ).split(",")
    if origin.strip()
]
CHAT_RATE_LIMIT = _int_setting("CHAT_RATE_LIMIT", 10, 1)
CHAT_RATE_WINDOW_SECONDS = _int_setting("CHAT_RATE_WINDOW_SECONDS", 60, 1)
PRODUCTS_PATH = PROJECT_ROOT / "backend" / "data" / "products.json"
