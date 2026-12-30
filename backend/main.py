import json
import logging
import time
from collections import defaultdict, deque
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from backend.ai_service import assistant
from backend.config import (
    CHAT_RATE_LIMIT,
    CHAT_RATE_WINDOW_SECONDS,
    FRONTEND_ORIGINS,
    PRODUCTS_PATH,
)
from backend.schemas import ChatRequest, ChatResponse, Product


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Shopwise Store API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://ai-integration-frontend-seven.vercel.app",
        "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
    # If you still get blocked, change allow_origins above to ["*"]
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_requests_by_ip: dict[str, deque[float]] = defaultdict(deque)
_rate_limit_checks = 0


@lru_cache(maxsize=1)
def load_products() -> list[Product]:
    try:
        payload = json.loads(Path(PRODUCTS_PATH).read_text(encoding="utf-8"))
        return [Product.model_validate(item) for item in payload]
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        logger.exception("Unable to load the product catalog.")
        raise RuntimeError("The product catalog could not be loaded.") from exc


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/products", response_model=list[Product])
def get_products(
    category: str | None = None,
    search: str | None = None,
) -> list[Product]:
    try:
        products = load_products()
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if category and category.lower() != "all":
        products = [
            product
            for product in products
            if product.category.lower() == category.lower()
        ]
    if search:
        query = search.strip().lower()
        products = [
            product
            for product in products
            if query
            in f"{product.name} {product.brand} {product.category} {product.description}".lower()
        ]
    return products


@app.get("/api/products/{product_id}", response_model=Product)
def get_product(product_id: str) -> Product:
    try:
        products = load_products()
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    product = next((item for item in products if item.id == product_id), None)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    return product


def _enforce_chat_limit(client_key: str) -> None:
    global _rate_limit_checks
    now = time.monotonic()
    cutoff = now - CHAT_RATE_WINDOW_SECONDS
    _rate_limit_checks += 1
    if _rate_limit_checks % 256 == 0:
        stale_clients = [
            key
            for key, timestamps in _requests_by_ip.items()
            if not timestamps or timestamps[-1] <= cutoff
        ]
        for key in stale_clients:
            del _requests_by_ip[key]
    timestamps = _requests_by_ip[client_key]
    while timestamps and timestamps[0] <= cutoff:
        timestamps.popleft()
    if len(timestamps) >= CHAT_RATE_LIMIT:
        raise HTTPException(
            status_code=429,
            detail="Chat limit reached. Please wait a minute and try again.",
            headers={"Retry-After": str(CHAT_RATE_WINDOW_SECONDS)},
        )
    timestamps.append(now)


@app.post("/api/chat", response_model=ChatResponse)
async def chat(payload: ChatRequest, request: Request) -> ChatResponse:
    _enforce_chat_limit(request.client.host if request.client else "unknown")

    try:
        products = load_products()
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    try:
        reply = await run_in_threadpool(assistant.answer, payload.message, products)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Gemini request failed.")
        raise HTTPException(
            status_code=502,
            detail="The shopping assistant is temporarily unavailable. Please try again.",
        ) from exc

    return ChatResponse(reply=reply)
