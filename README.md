# Shopwise

A responsive demo storefront with a local product catalog and a guardrailed Gemini shopping assistant.

## Features

- 60 sample products (12 per category) across Electronics, Fashion, Home, Appliances, and Accessories, with image fallbacks and 12-item infinite-scroll batches.
- Responsive storefront with Amazon-style category navigation, promotional filters, live search, sorting, product details, wishlist, and persistent cart.
- Local mock account/sign-in, a validated shipping and payment flow, saved order details, and checkout confirmation; prices are consistently displayed in USD.
- Liquid-glass mesh background, cards, drawers, and dialogs, with spotlight effects, keyboard/backdrop dismissal, and reduced-motion-aware animations.
- FastAPI catalog and chat endpoints.
- Gemini grounding restricted to the supplied catalog, with greetings, product questions, and out-of-scope questions handled by the assistant.
- Per-client in-memory chat rate limiting.

## Run locally

1. Create and activate a virtual environment, then install dependencies:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` for AI chat. The model defaults to `gemini-3.1-flash-lite`.

3. Start the API from the project root:

   ```powershell
   uvicorn backend.main:app --reload
   ```

4. Serve the `frontend` directory on port 5500 (for example, with the VS Code Live Server extension), then open `http://127.0.0.1:5500`.

The frontend calls the API at `http://127.0.0.1:8000`. If you use a different origin, update `FRONTEND_ORIGINS` in `.env`. Without a Gemini key, catalog browsing still works and chat returns a clear configuration error.

## API

- `GET /api/health` — service health.
- `GET /api/products?category=Electronics&search=headphones` — catalog, optionally filtered.
- `GET /api/products/{product_id}` — one catalog product.
- `POST /api/chat` — `{ "message": "What headphones are under $150?" }`.

The chat endpoint only supports shopping help for the included catalog; it does not have access to orders, inventory, shipping, or store policy data. Its in-memory rate limit resets when the server restarts and is intended for this demo, not as a substitute for a distributed production rate limiter.
