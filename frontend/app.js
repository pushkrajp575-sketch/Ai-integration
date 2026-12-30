const API_BASE = "https://ai-integration-pafn.onrender.com/api";
const CATEGORIES = ["All", "Electronics", "Fashion", "Home", "Appliances", "Accessories"];
const PAGE_SIZE = 12;
const CART_KEY = "shopwise-cart-v1";
const USER_KEY = "shopwise-user-v1";
const WISHLIST_KEY = "shopwise-wishlist-v1";
const ORDERS_KEY = "shopwise-orders-v1";

function loadJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function loadCart() {
  const cart = loadJSON(CART_KEY, []);
  return Array.isArray(cart)
    ? cart.filter((item) => item && typeof item.id === "string" && Number.isInteger(item.quantity) && item.quantity > 0)
      .map((item) => ({ id: item.id, quantity: Math.min(item.quantity, 99) }))
    : [];
}

function loadUser() {
  const user = loadJSON(USER_KEY, null);
  return user && typeof user.name === "string" && typeof user.email === "string"
    ? { name: user.name.slice(0, 40), email: user.email }
    : null;
}

function loadWishlist() {
  const wishlist = loadJSON(WISHLIST_KEY, []);
  return Array.isArray(wishlist) ? wishlist.filter((id) => typeof id === "string") : [];
}

function loadOrders() {
  const orders = loadJSON(ORDERS_KEY, []);
  return Array.isArray(orders)
    ? orders.filter((order) => order && typeof order.id === "string" && Number.isFinite(order.total))
    : [];
}

const state = {
  products: [],
  category: "All",
  search: "",
  sort: "featured",
  maxPrice: null,
  trend: null,
  wishlistOnly: false,
  visibleCount: PAGE_SIZE,
  cart: loadCart(),
  user: loadUser(),
  favorites: new Set(loadWishlist()),
  orders: loadOrders(),
  drawer: null,
  detailProduct: null,
  detailQuantity: 1,
  accountMode: "signin",
  toastTimer: null,
  checkout: null,
};
const dialogCloseTimers = new WeakMap();

const el = {
  grid: document.querySelector("#product-grid"),
  gridSentinel: document.querySelector("#grid-sentinel"),
  loadMore: document.querySelector("#load-more"),
  chips: document.querySelector("#category-chips"),
  count: document.querySelector("#result-count"),
  empty: document.querySelector("#empty-state"),
  filterRow: document.querySelector("#active-filter-row"),
  filterLabel: document.querySelector("#active-filter-label"),
  searchForm: document.querySelector("#search-form"),
  search: document.querySelector("#search-input"),
  sort: document.querySelector("#sort-select"),
  tabs: document.querySelector("#category-tabs"),
  indicator: document.querySelector(".nav-indicator"),
  cartCount: document.querySelector("#cart-count"),
  drawerCartCount: document.querySelector("#drawer-cart-count"),
  cartDrawer: document.querySelector("#cart-drawer"),
  sidebar: document.querySelector("#all-sidebar"),
  chatDrawer: document.querySelector("#chat-drawer"),
  scrim: document.querySelector("#drawer-scrim"),
  cartItems: document.querySelector("#cart-items"),
  cartEmpty: document.querySelector("#cart-empty"),
  cartSummary: document.querySelector("#cart-summary"),
  cartSubtotal: document.querySelector("#cart-subtotal"),
  detailDialog: document.querySelector("#product-dialog"),
  detail: document.querySelector("#product-detail"),
  accountDialog: document.querySelector("#account-dialog"),
  checkoutDialog: document.querySelector("#checkout-dialog"),
  checkoutContent: document.querySelector("#checkout-content"),
  ordersDialog: document.querySelector("#orders-dialog"),
  chatIntro: document.querySelector("#chat-intro"),
  chatMessages: document.querySelector("#chat-messages"),
  chatForm: document.querySelector("#chat-form"),
  chatInput: document.querySelector("#chat-input"),
  toast: document.querySelector("#toast"),
};

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    showToast("Browser storage is unavailable. Changes may not be saved.");
    return false;
  }
}

function money(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function escapeAttribute(value) {
  return escapeHTML(value);
}

function placeholderImage(product) {
  const backgrounds = {
    Electronics: ["#e6eef3", "#d8e3eb", "#405a70"],
    Fashion: ["#f4e8e1", "#edd5c8", "#8a5c4c"],
    Home: ["#eceee5", "#dfe4d5", "#64745f"],
    Appliances: ["#e9ecec", "#d9e0e1", "#536a72"],
    Accessories: ["#f0e8db", "#e5d7c2", "#78664f"],
  };
  const [background, accent, ink] = backgrounds[product.category] || backgrounds.Home;
  const label = escapeHTML(product.name.slice(0, 42));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${background}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><circle cx="400" cy="245" r="108" fill="#fff" fill-opacity=".35"/><path d="M355 245h90M400 200v90" stroke="${ink}" stroke-width="11" stroke-linecap="round" opacity=".68"/><text x="400" y="430" text-anchor="middle" fill="${ink}" font-family="Arial,sans-serif" font-size="23" font-weight="600">${label}</text><text x="400" y="468" text-anchor="middle" fill="${ink}" font-family="Arial,sans-serif" font-size="13" letter-spacing="3" opacity=".7">SHOPWISE · ${escapeHTML(product.category.toUpperCase())}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function installImageFallback(image, product) {
  const applyFallback = () => {
    image.src = placeholderImage(product);
    image.classList.add("image-fallback");
  };
  image.addEventListener("error", applyFallback, { once: true });
  if (!product.image || (image.complete && image.naturalWidth === 0)) applyFallback();
}

function stars(rating) {
  const filled = Math.round(Number(rating) || 0);
  return `<span class="star-icons" aria-hidden="true">${Array.from({ length: 5 }, (_, index) => `
    <svg class="${index < filled ? "star-filled" : ""}" viewBox="0 0 20 20"><path d="m10 1.7 2.5 5.1 5.6.8-4.1 4 .97 5.7L10 14.6l-5 2.7.96-5.7-4.1-4 5.65-.8z"/></svg>`).join("")}</span>`;
}

function setAccountHeader() {
  const greeting = document.querySelector("#account-greeting");
  greeting.textContent = state.user?.name ? `Hello, ${state.user.name}` : "Hello, sign in";
  document.querySelector("#profile-name").textContent = state.user?.name || "Shopper";
  document.querySelector("#profile-avatar").textContent = state.user?.name?.trim()?.[0]?.toUpperCase() || "S";
  document.querySelector("#signed-out-panel").classList.toggle("hidden", Boolean(state.user?.name));
  document.querySelector("#signed-in-panel").classList.toggle("hidden", !state.user?.name);
}

async function fetchProducts() {
  el.grid.innerHTML = '<div class="loading-state">Gathering the good stuff...</div>';
  try {
    const response = await fetch(`${API_BASE}/products`);
    if (!response.ok) throw new Error(`Catalog request failed (${response.status}).`);
    const products = await response.json();
    if (!Array.isArray(products)) throw new Error("The catalog response was not a product list.");
    state.products = products;
    renderCategories();
    renderProducts();
    renderCart();
  } catch {
    el.grid.innerHTML = '<div class="loading-state">We couldn’t load the collection. Check that the API is running, then refresh.</div>';
    el.count.textContent = "Catalog unavailable";
  }
}

function renderCategories() {
  el.chips.innerHTML = CATEGORIES.map((category) => `
    <button class="category-chip ${state.category === category ? "active" : ""}" data-category="${category}" type="button">
      ${category === "All" ? "All finds" : category}
    </button>`).join("");
  updateCategoryTabs();
}

function updateCategoryTabs() {
  const tabs = [...el.tabs.querySelectorAll(".nav-link[data-category]")];
  tabs.forEach((tab) => {
    const active = tab.dataset.category === state.category;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-current", active ? "true" : "false");
  });
  const activeTab = tabs.find((tab) => tab.dataset.category === state.category);
  if (activeTab) {
    el.indicator.style.width = `${activeTab.offsetWidth}px`;
    el.indicator.style.transform = `translateX(${activeTab.offsetLeft}px)`;
  }
}

function filteredProducts() {
  const query = state.search.toLowerCase().trim();
  const result = state.products.filter((product) => {
    const matchesCategory = state.category === "All" || product.category === state.category;
    const haystack = `${product.name} ${product.brand} ${product.category} ${product.description}`.toLowerCase();
    const matchesSearch = !query || haystack.includes(query);
    const matchesPrice = state.maxPrice === null || product.price < state.maxPrice;
    const matchesTrend = !state.trend
      || (state.trend === "new" && product.badge?.toLowerCase() === "new")
      || (state.trend === "bestsellers" && product.review_count >= 500);
    const matchesWishlist = !state.wishlistOnly || state.favorites.has(product.id);
    return matchesCategory && matchesSearch && matchesPrice && matchesTrend && matchesWishlist;
  });
  if (state.sort === "price-asc") result.sort((a, b) => a.price - b.price);
  if (state.sort === "price-desc") result.sort((a, b) => b.price - a.price);
  if (state.sort === "rating") result.sort((a, b) => b.rating - a.rating);
  if (state.trend === "bestsellers") result.sort((a, b) => b.review_count - a.review_count);
  return result;
}

function renderProducts() {
  const products = filteredProducts();
  el.count.textContent = `${products.length} ${products.length === 1 ? "thoughtful find" : "thoughtful finds"}`;
  el.grid.classList.toggle("hidden", products.length === 0);
  el.empty.classList.toggle("hidden", products.length > 0);
  const filters = [];
  if (state.search) filters.push(`Search: “${state.search}”`);
  if (state.category !== "All") filters.push(state.category);
  if (state.maxPrice !== null) filters.push(`Under ${money(state.maxPrice)}`);
  if (state.trend) filters.push(state.trend === "new" ? "New releases" : state.trend === "bestsellers" ? "Bestsellers" : "");
  if (state.wishlistOnly) filters.push("Wishlist");
  el.filterRow.classList.toggle("hidden", filters.length === 0);
  el.filterLabel.textContent = filters.join(" · ");
  const visibleProducts = products.slice(0, state.visibleCount);
  el.grid.innerHTML = visibleProducts.map((product, index) => `
    <article class="product-card reveal-card" data-product-card="${escapeAttribute(product.id)}" tabindex="0" aria-label="View ${escapeAttribute(product.name)} details" style="--card-index:${Math.min(index, 7)}">
      <div class="product-image-wrap" data-open-product="${escapeAttribute(product.id)}">
        <img class="product-image" src="${escapeAttribute(product.image)}" alt="${escapeAttribute(product.name)}" loading="lazy">
        ${product.badge ? `<span class="product-badge">${escapeHTML(product.badge)}</span>` : ""}
        <button class="favorite-button ${state.favorites.has(product.id) ? "active" : ""}" data-favorite="${escapeAttribute(product.id)}" type="button" aria-label="${state.favorites.has(product.id) ? "Remove from" : "Add to"} wishlist">${state.favorites.has(product.id) ? "♥" : "♡"}</button>
      </div>
      <div class="product-copy" data-open-product="${escapeAttribute(product.id)}">
        <p class="product-category">${escapeHTML(product.category)} · ${escapeHTML(product.brand)}</p>
        <h3 class="product-name">${escapeHTML(product.name)}</h3>
        <div class="product-rating" aria-label="${product.rating} out of 5 stars">${stars(product.rating)} <span>${product.rating} (${Number(product.review_count).toLocaleString()})</span></div>
        <div class="product-bottom"><div class="product-price">${money(product.price)} ${product.original_price ? `<del>${money(product.original_price)}</del>` : ""}</div></div>
      </div>
      <button class="add-button" data-add="${escapeAttribute(product.id)}" type="button" aria-label="Add ${escapeAttribute(product.name)} to bag"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
    </article>`).join("");
  observeReveal(el.grid.querySelectorAll(".reveal-card"));
  el.grid.querySelectorAll(".product-image").forEach((image) => {
    const product = state.products.find((item) => item.id === image.closest("[data-product-card]")?.dataset.productCard);
    if (product) installImageFallback(image, product);
  });
  const hasMore = visibleProducts.length < products.length;
  el.loadMore.classList.toggle("hidden", !hasMore);
  if (hasMore) paginationObserver.observe(el.gridSentinel);
  else paginationObserver.unobserve(el.gridSentinel);
}

function observeReveal(nodes) {
  if (!("IntersectionObserver" in window)) {
    nodes.forEach((node) => node.classList.add("is-visible"));
    return;
  }
  nodes.forEach((node) => revealObserver.observe(node));
}

const revealObserver = "IntersectionObserver" in window ? new IntersectionObserver((entries, observer) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.08 }) : {
  observe(node) { node.classList.add("is-visible"); },
  unobserve() {},
};

const paginationObserver = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  if (entries.some((entry) => entry.isIntersecting)) loadNextPage();
}, { rootMargin: "320px 0px" }) : {
  observe() {},
  unobserve() {},
};

function loadNextPage() {
  const count = filteredProducts().length;
  if (state.visibleCount >= count) return;
  state.visibleCount = Math.min(state.visibleCount + PAGE_SIZE, count);
  renderProducts();
}

function resetVisibleProducts() {
  state.visibleCount = PAGE_SIZE;
}

function resetFilters() {
  state.category = "All";
  state.search = "";
  state.maxPrice = null;
  state.trend = null;
  state.wishlistOnly = false;
  resetVisibleProducts();
  el.search.value = "";
  updateCategoryTabs();
  renderCategories();
  renderProducts();
}

function chooseCategory(category, scroll = true) {
  state.category = CATEGORIES.includes(category) ? category : "All";
  state.trend = null;
  state.maxPrice = null;
  state.wishlistOnly = false;
  resetVisibleProducts();
  updateCategoryTabs();
  renderCategories();
  renderProducts();
  if (scroll) document.querySelector("#collection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function addToCart(id, quantity = 1) {
  const product = state.products.find((entry) => entry.id === id);
  if (!product) return;
  const existing = state.cart.find((item) => item.id === id);
  if (existing) existing.quantity += quantity;
  else state.cart.push({ id, quantity });
  saveJSON(CART_KEY, state.cart);
  renderCart();
  document.querySelector("#cart-count").classList.remove("badge-pulse");
  requestAnimationFrame(() => document.querySelector("#cart-count").classList.add("badge-pulse"));
  showToast(`${product.name} added to your bag.`);
}

function updateQuantity(id, amount) {
  const item = state.cart.find((entry) => entry.id === id);
  if (!item) return;
  item.quantity += amount;
  if (item.quantity <= 0) state.cart = state.cart.filter((entry) => entry.id !== id);
  saveJSON(CART_KEY, state.cart);
  renderCart();
}

function renderCart() {
  state.cart = state.cart.filter((item) => state.products.some((product) => product.id === item.id));
  saveJSON(CART_KEY, state.cart);
  const count = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  el.cartCount.textContent = count;
  el.drawerCartCount.textContent = `(${count})`;
  el.cartEmpty.classList.toggle("hidden", count > 0);
  el.cartItems.classList.toggle("hidden", count === 0);
  el.cartSummary.classList.toggle("hidden", count === 0);
  el.cartItems.innerHTML = state.cart.map((item) => {
    const product = state.products.find((entry) => entry.id === item.id);
    if (!product) return "";
    return `<article class="cart-item">
      <img src="${escapeAttribute(product.image)}" alt="">
      <div><h3 class="cart-item-name">${escapeHTML(product.name)}</h3><span class="cart-item-price">${money(product.price)}</span>
        <div class="quantity-control"><button data-quantity="-1" data-id="${escapeAttribute(item.id)}" type="button" aria-label="Decrease quantity">−</button><span>${item.quantity}</span><button data-quantity="1" data-id="${escapeAttribute(item.id)}" type="button" aria-label="Increase quantity">+</button></div>
      </div>
      <button class="remove-item" data-remove="${escapeAttribute(item.id)}" type="button" aria-label="Remove ${escapeAttribute(product.name)}">×</button>
    </article>`;
  }).join("");
  el.cartItems.querySelectorAll("img").forEach((image) => {
    const product = state.products.find((entry) => entry.id === image.closest(".cart-item")?.querySelector("[data-remove]")?.dataset.remove);
    if (product) installImageFallback(image, product);
  });
  const subtotal = state.cart.reduce((sum, item) => sum + (state.products.find((product) => product.id === item.id)?.price || 0) * item.quantity, 0);
  el.cartSubtotal.textContent = money(subtotal);
}

function closeDrawers() {
  [el.sidebar, el.cartDrawer, el.chatDrawer].forEach((drawer) => {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
  });
  document.querySelector("#all-toggle").setAttribute("aria-expanded", "false");
  el.scrim.classList.add("hidden");
  document.body.classList.remove("drawer-open");
  state.drawer = null;
}

function openDrawer(drawer) {
  closeDrawers();
  state.drawer = drawer;
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
  el.scrim.classList.remove("hidden");
  document.body.classList.add("drawer-open");
  if (drawer === el.sidebar) document.querySelector("#all-toggle").setAttribute("aria-expanded", "true");
  const firstControl = drawer.querySelector("button:not([disabled])");
  window.setTimeout(() => firstControl?.focus(), 120);
}

function openAssistant() {
  openDrawer(el.chatDrawer);
  window.setTimeout(() => el.chatInput.focus(), 150);
}

function closeDialog(dialog, onClosed) {
  if (!dialog.open) {
    onClosed?.();
    return;
  }
  window.clearTimeout(dialogCloseTimers.get(dialog));
  dialog.classList.add("is-closing");
  const timer = window.setTimeout(() => {
    dialog.classList.remove("is-closing");
    if (dialog.open) dialog.close();
    onClosed?.();
  }, 190);
  dialogCloseTimers.set(dialog, timer);
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.add("show");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => el.toast.classList.remove("show"), 2500);
}

function openProduct(id) {
  const product = state.products.find((entry) => entry.id === id);
  if (!product) return;
  closeDrawers();
  state.detailProduct = product;
  state.detailQuantity = 1;
  renderProductDetail();
  el.detailDialog.showModal();
  fetch(`${API_BASE}/products/${encodeURIComponent(id)}`)
    .then((response) => response.ok ? response.json() : null)
    .then((detail) => {
      if (detail && detail.id === id && state.detailProduct?.id === id) {
        state.detailProduct = detail;
        renderProductDetail();
      }
    })
    .catch(() => {});
}

function renderProductDetail() {
  const product = state.detailProduct;
  if (!product) return;
  const saved = state.favorites.has(product.id);
  el.detail.innerHTML = `
    <div class="detail-image-wrap"><img class="detail-image" src="${escapeAttribute(product.image)}" alt="${escapeAttribute(product.name)}"></div>
    <div class="detail-copy">
      <span class="detail-category">${escapeHTML(product.category)} <i>·</i> ${escapeHTML(product.brand)}</span>
      <h2 id="detail-title">${escapeHTML(product.name)}</h2>
      <div class="detail-rating">${stars(product.rating)} <strong>${product.rating}</strong><span>${Number(product.review_count).toLocaleString()} reviews</span></div>
      <div class="detail-price">${money(product.price)} ${product.original_price ? `<del>${money(product.original_price)}</del>` : ""}</div>
      <p class="detail-description">${escapeHTML(product.description)}</p>
      <div class="stock-status"><span></span> Available in our demo catalog</div>
      <div class="detail-quantity"><span>Quantity</span><div><button type="button" data-detail-quantity="-1" aria-label="Decrease quantity">−</button><strong>${state.detailQuantity}</strong><button type="button" data-detail-quantity="1" aria-label="Increase quantity">+</button></div></div>
      <div class="detail-actions"><button class="primary-button" id="detail-add">Add to bag <span>→</span></button><button class="buy-button" id="detail-buy">Buy now</button></div>
      <button class="wishlist-action ${saved ? "saved" : ""}" id="detail-wishlist">${saved ? "♥ Saved to your wishlist" : "♡ Save to wishlist"}</button>
      <p class="detail-currency-note">Prices shown in USD · Demo storefront</p>
    </div>`;
  installImageFallback(el.detail.querySelector(".detail-image"), product);
  el.detail.querySelector("[data-detail-quantity='-1']").disabled = state.detailQuantity <= 1;
}

function placeholderImage() {
  return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 480'%3E%3Crect width='640' height='480' fill='%23f1efeb'/%3E%3Ccircle cx='320' cy='220' r='54' fill='%23e5ddd2'/%3E%3Cpath d='M275 220h90m-45-45v90' stroke='%23c8b6a3' stroke-width='8' stroke-linecap='round'/%3E%3C/svg%3E";
}

function toggleFavorite(id) {
  if (state.favorites.has(id)) state.favorites.delete(id);
  else state.favorites.add(id);
  saveJSON(WISHLIST_KEY, [...state.favorites]);
  renderProducts();
  if (el.detailDialog.open && state.detailProduct?.id === id) renderProductDetail();
}

function openAccount() {
  closeDrawers();
  setAccountHeader();
  el.accountDialog.showModal();
}

function setAccountMode(mode) {
  state.accountMode = mode;
  document.querySelectorAll(".account-tab").forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  document.querySelector("#account-submit").innerHTML = `${mode === "signup" ? "Create account" : "Continue"} <span>→</span>`;
}

function openOrders() {
  const orders = Array.isArray(state.orders) ? state.orders : [];
  el.ordersDialog.querySelector(".orders-content").innerHTML = `
    <span class="eyebrow">YOUR SHOPWISE HISTORY</span><h2 id="orders-title">Your <em>orders.</em></h2>
    ${orders.length ? `<div class="orders-list">${orders.map((order) => `<article><div><strong>${escapeHTML(order.id)}</strong><small>${escapeHTML(order.date)} · ${escapeHTML(order.paymentMethod || "Demo order")}</small><small>Delivering to ${escapeHTML(order.customerName || "Shopper")}: ${escapeHTML(order.address || "Address saved with order")}</small></div><span>${money(order.total)}</span></article>`).join("")}</div>` : `<div class="orders-empty"><span>✳</span><h3>Your next good find is out there.</h3><p>Placed demo orders will show up here.</p><button class="primary-button" id="orders-shop">Explore the collection <span>→</span></button></div>`}`;
  el.ordersDialog.showModal();
}

function startCheckout() {
  if (!state.cart.length) {
    showToast("Your bag is empty. Add something lovely first.");
    return;
  }
  state.checkout = { step: 1, shipping: {}, payment: "upi", paymentDetails: {} };
  closeDrawers();
  renderCheckout();
  el.checkoutDialog.showModal();
}

function checkoutTotals() {
  const subtotal = state.cart.reduce((sum, item) => (
    sum + (state.products.find((product) => product.id === item.id)?.price || 0) * item.quantity
  ), 0);
  return { subtotal, shipping: 0, total: subtotal };
}

function renderCheckoutSummary() {
  const { subtotal, shipping, total } = checkoutTotals();
  const itemCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  return `<aside class="checkout-summary">
    <h3>Order summary <span>${itemCount} ${itemCount === 1 ? "item" : "items"}</span></h3>
    <div class="checkout-line-items">${state.cart.map((item) => {
      const product = state.products.find((entry) => entry.id === item.id);
      if (!product) return "";
      return `<article class="checkout-line-item"><img src="${escapeAttribute(product.image)}" alt=""><div><strong>${escapeHTML(product.name)}</strong><small>Qty ${item.quantity} · ${money(product.price)} each</small></div><b>${money(product.price * item.quantity)}</b></article>`;
    }).join("")}</div>
    <div class="checkout-totals"><div><span>Subtotal</span><strong>${money(subtotal)}</strong></div><div><span>Shipping</span><strong class="free-shipping">Free</strong></div><div class="checkout-grand-total"><span>Total</span><strong>${money(total)}</strong></div></div>
  </aside>`;
}

function renderCheckout() {
  const checkout = state.checkout;
  if (!checkout) return;
  const steps = `<div class="checkout-steps"><span class="${checkout.step === 1 ? "active" : "complete"}"><b>1</b> Shipping</span><i></i><span class="${checkout.step === 2 ? "active" : ""}"><b>2</b> Payment</span></div>`;
  const shipping = checkout.shipping;
  let form;
  if (checkout.step === 1) {
    form = `<section class="checkout-form-panel"><span class="eyebrow">STEP 1 OF 2</span><h2 id="checkout-title">Where should we <em>send it?</em></h2><p class="checkout-form-intro">Add your delivery details to continue.</p>
      <form id="shipping-form" novalidate>
        <div class="checkout-fields">
          <div class="checkout-field full"><label for="ship-name">Full name</label><input id="ship-name" name="fullName" autocomplete="name" required value="${escapeAttribute(shipping.fullName || "")}" placeholder="Name for delivery"><small class="field-error" data-error-for="fullName"></small></div>
          <div class="checkout-field"><label for="ship-phone">Phone number</label><input id="ship-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required value="${escapeAttribute(shipping.phone || "")}" placeholder="10-digit phone number"><small class="field-error" data-error-for="phone"></small></div>
          <div class="checkout-field"><label for="ship-email">Email address</label><input id="ship-email" name="email" type="email" autocomplete="email" required value="${escapeAttribute(shipping.email || "")}" placeholder="you@example.com"><small class="field-error" data-error-for="email"></small></div>
          <div class="checkout-field full"><label for="ship-address">Street address</label><input id="ship-address" name="address" autocomplete="street-address" required value="${escapeAttribute(shipping.address || "")}" placeholder="House number and street"><small class="field-error" data-error-for="address"></small></div>
          <div class="checkout-field"><label for="ship-city">City</label><input id="ship-city" name="city" autocomplete="address-level2" required value="${escapeAttribute(shipping.city || "")}" placeholder="City"><small class="field-error" data-error-for="city"></small></div>
          <div class="checkout-field"><label for="ship-state">State</label><input id="ship-state" name="state" autocomplete="address-level1" required value="${escapeAttribute(shipping.state || "")}" placeholder="State"><small class="field-error" data-error-for="state"></small></div>
          <div class="checkout-field"><label for="ship-pin">PIN code</label><input id="ship-pin" name="pinCode" inputmode="numeric" autocomplete="postal-code" required maxlength="6" value="${escapeAttribute(shipping.pinCode || "")}" placeholder="6-digit PIN"><small class="field-error" data-error-for="pinCode"></small></div>
        </div>
        <button class="primary-button checkout-next" type="submit">Continue to payment <span>→</span></button>
      </form></section>`;
  } else {
    const payment = checkout.payment;
    const details = checkout.paymentDetails;
    const paymentInput = payment === "upi"
      ? `<div class="checkout-field payment-extra"><label for="upi-id">UPI ID</label><input id="upi-id" name="upiId" autocomplete="off" value="${escapeAttribute(details.upiId || "")}" placeholder="name@bank"><small class="field-error" data-error-for="upiId"></small><small class="payment-hint">Mock payment only. No transfer will be made.</small></div>`
      : payment === "card"
        ? `<div class="card-fields payment-extra"><div class="checkout-field full"><label for="card-number">Card number</label><input id="card-number" name="cardNumber" inputmode="numeric" autocomplete="off" maxlength="19" value="${escapeAttribute(details.cardNumber || "")}" placeholder="4242 4242 4242 4242"><small class="field-error" data-error-for="cardNumber"></small></div><div class="checkout-field"><label for="card-expiry">Expiry</label><input id="card-expiry" name="cardExpiry" autocomplete="off" maxlength="5" value="${escapeAttribute(details.cardExpiry || "")}" placeholder="MM/YY"><small class="field-error" data-error-for="cardExpiry"></small></div><div class="checkout-field"><label for="card-cvv">Security code</label><input id="card-cvv" name="cardCvv" type="password" inputmode="numeric" autocomplete="off" maxlength="4" value="${escapeAttribute(details.cardCvv || "")}" placeholder="CVV"><small class="field-error" data-error-for="cardCvv"></small></div><small class="payment-hint full">Demo fields only. Do not enter real payment details.</small></div>`
        : `<p class="cod-note">Pay in cash when your order arrives. No payment details are needed for this demo.</p>`;
    form = `<section class="checkout-form-panel"><span class="eyebrow">STEP 2 OF 2</span><h2 id="checkout-title">Choose how to <em>pay.</em></h2><p class="checkout-form-intro">Select a mock payment method.</p>
      <form id="payment-form" novalidate>
        <div class="payment-options">
          <label class="payment-card ${payment === "upi" ? "selected" : ""}"><input type="radio" name="payment" value="upi" ${payment === "upi" ? "checked" : ""}><span class="payment-icon">UPI</span><span><strong>UPI</strong><small>Pay with a UPI ID</small></span></label>
          <label class="payment-card ${payment === "card" ? "selected" : ""}"><input type="radio" name="payment" value="card" ${payment === "card" ? "checked" : ""}><span class="payment-icon card-icon">▰</span><span><strong>Credit / Debit Card</strong><small>Mock card details</small></span></label>
          <label class="payment-card ${payment === "cod" ? "selected" : ""}"><input type="radio" name="payment" value="cod" ${payment === "cod" ? "checked" : ""}><span class="payment-icon cod-icon">₹</span><span><strong>Cash on Delivery</strong><small>Pay when it arrives</small></span></label>
        </div>
        ${paymentInput}<p class="field-error payment-error" id="payment-error" aria-live="polite"></p>
        <div class="checkout-step-actions"><button class="back-button" type="button" id="checkout-back">← Back</button><button class="primary-button place-order-button" type="submit">Place Order <span>→</span></button></div>
      </form></section>`;
  }
  el.checkoutContent.innerHTML = `<div class="checkout-layout"><div class="checkout-main">${steps}${form}</div>${renderCheckoutSummary()}</div>`;
  el.checkoutContent.querySelectorAll(".checkout-line-item img").forEach((image, index) => {
    const item = state.cart[index];
    const product = state.products.find((entry) => entry.id === item?.id);
    if (product) installImageFallback(image, product);
  });
}

function validateShippingForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  const digits = String(values.phone || "").replace(/\D/g, "");
  const checks = {
    fullName: [Boolean(String(values.fullName || "").trim()), "Enter your full name."],
    phone: [/^\+?[\d\s().-]{8,20}$/.test(values.phone || "") && digits.length >= 10 && digits.length <= 15, "Enter a valid phone number."],
    email: [form.elements.email.validity.valid, "Enter a valid email address."],
    address: [Boolean(String(values.address || "").trim()), "Enter your street address."],
    city: [Boolean(String(values.city || "").trim()), "Enter your city."],
    state: [Boolean(String(values.state || "").trim()), "Enter your state."],
    pinCode: [/^\d{6}$/.test(values.pinCode || ""), "Enter a valid 6-digit PIN code."],
  };
  let firstInvalid = null;
  Object.entries(checks).forEach(([name, [valid, message]]) => {
    const input = form.elements[name];
    const error = form.querySelector(`[data-error-for="${name}"]`);
    input.setAttribute("aria-invalid", String(!valid));
    error.textContent = valid ? "" : message;
    if (!valid && !firstInvalid) firstInvalid = input;
  });
  if (firstInvalid) {
    firstInvalid.focus();
    return null;
  }
  values.fullName = String(values.fullName).trim();
  return values;
}

function savePaymentValues(form) {
  const details = state.checkout.paymentDetails;
  if (state.checkout.payment === "upi") details.upiId = form.elements.upiId?.value.trim() || "";
  if (state.checkout.payment === "card") {
    details.cardNumber = form.elements.cardNumber?.value || "";
    details.cardExpiry = form.elements.cardExpiry?.value.trim() || "";
    details.cardCvv = form.elements.cardCvv?.value || "";
  }
}

function validatePaymentForm(form) {
  const method = state.checkout.payment;
  const checks = [];
  if (method === "upi") {
    const input = form.elements.upiId;
    const valid = /^[\w.-]+@[\w.-]+$/.test(input.value.trim());
    checks.push([input, valid, "Enter a valid UPI ID.", "upiId"]);
  } else if (method === "card") {
    const number = form.elements.cardNumber;
    const expiry = form.elements.cardExpiry;
    const cvv = form.elements.cardCvv;
    checks.push([number, /^\d{16}$/.test(number.value.replace(/\D/g, "")), "Enter a 16-digit card number.", "cardNumber"]);
    checks.push([expiry, /^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry.value.trim()), "Use MM/YY for the expiry date.", "cardExpiry"]);
    checks.push([cvv, /^\d{3,4}$/.test(cvv.value.trim()), "Enter a 3- or 4-digit security code.", "cardCvv"]);
  }
  let firstInvalid = null;
  checks.forEach(([input, valid, message, name]) => {
    const error = form.querySelector(`[data-error-for="${name}"]`);
    input.setAttribute("aria-invalid", String(!valid));
    error.textContent = valid ? "" : message;
    if (!valid && !firstInvalid) firstInvalid = input;
  });
  const error = form.querySelector("#payment-error");
  error.textContent = method ? "" : "Choose a payment method.";
  if (firstInvalid) firstInvalid.focus();
  return !firstInvalid && Boolean(method);
}

function placeOrder() {
  const { subtotal, total } = checkoutTotals();
  const itemCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  const order = {
    id: `SW-${Date.now().toString(36).toUpperCase()}`,
    date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }),
    total,
    subtotal,
    shipping: 0,
    itemCount,
    customerName: state.checkout.shipping.fullName,
    email: state.checkout.shipping.email,
    phone: state.checkout.shipping.phone,
    address: `${state.checkout.shipping.address}, ${state.checkout.shipping.city}, ${state.checkout.shipping.state} ${state.checkout.shipping.pinCode}`,
    paymentMethod: { upi: "UPI", card: "Credit / Debit Card", cod: "Cash on Delivery" }[state.checkout.payment],
    items: state.cart.map((item) => {
      const product = state.products.find((entry) => entry.id === item.id);
      return { id: item.id, name: product?.name || "Product", price: product?.price || 0, quantity: item.quantity };
    }),
  };
  const previousOrders = state.orders;
  state.orders = [order, ...previousOrders].slice(0, 20);
  if (!saveJSON(ORDERS_KEY, state.orders)) {
    state.orders = previousOrders;
    return;
  }
  state.cart = [];
  saveJSON(CART_KEY, state.cart);
  renderCart();
  state.checkout = null;
  renderOrderConfirmation(order);
}

function renderOrderConfirmation(order) {
  el.checkoutContent.innerHTML = `
    <div class="order-success">
      <div class="order-success-icon"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="m10 20 7 7 14-15"/></svg></div>
      <span class="eyebrow">ALL WRAPPED UP</span><h2 id="checkout-title">Order <em>placed!</em></h2>
      <p class="checkout-lead">Thanks, ${escapeHTML(order.customerName)}. Your demo order is confirmed.</p>
      <div class="order-summary"><div><span>Order number</span><strong>${escapeHTML(order.id)}</strong></div><div><span>Delivering to</span><strong>${escapeHTML(order.customerName)}<br>${escapeHTML(order.address)}</strong></div><div><span>Payment</span><strong>${escapeHTML(order.paymentMethod)}</strong></div><div><span>Order total</span><strong>${money(order.total)}</strong></div></div>
      <p class="checkout-footnote">This is a mock checkout. No payment was collected.</p><button class="primary-button" id="checkout-done">Keep exploring <span>→</span></button>
    </div>`;
}

function appendMessage(text, role, isError = false) {
  const message = document.createElement("div");
  message.className = `message ${role}${isError ? " error" : ""}`;
  message.textContent = text;
  el.chatMessages.append(message);
  el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
}

async function sendChatMessage(message) {
  const cleanMessage = message.trim();
  if (!cleanMessage) return;
  el.chatIntro.classList.add("hidden");
  el.chatMessages.classList.remove("hidden");
  appendMessage(cleanMessage, "user");
  el.chatInput.value = "";
  const submit = el.chatForm.querySelector("[type='submit']");
  submit.disabled = true;
  const typing = document.createElement("div");
  typing.className = "typing-indicator";
  typing.setAttribute("role", "status");
  typing.innerHTML = '<span class="typing-label">Finding a thoughtful answer...</span><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
  el.chatMessages.append(typing);
  el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
  try {
    const response = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: cleanMessage }),
    });
    const payload = await response.json();
    typing.remove();
    if (!response.ok) throw new Error(payload.detail || "The assistant couldn't respond right now.");
    appendMessage(payload.reply, "assistant");
  } catch (error) {
    typing.remove();
    appendMessage(error.message || "The assistant couldn't respond right now.", "assistant", true);
  } finally {
    submit.disabled = false;
    el.chatInput.focus();
  }
}

document.querySelector("#all-toggle").addEventListener("click", () => {
  if (state.drawer === el.sidebar) closeDrawers();
  else openDrawer(el.sidebar);
});
document.querySelector("#mobile-menu-toggle").addEventListener("click", () => openDrawer(el.sidebar));
document.querySelector("#cart-toggle").addEventListener("click", () => openDrawer(el.cartDrawer));
document.querySelector("#account-toggle").addEventListener("click", openAccount);
document.querySelector("#nav-assistant").addEventListener("click", openAssistant);
document.querySelector("#assistant-fab").addEventListener("click", openAssistant);
document.querySelector("#banner-assistant").addEventListener("click", openAssistant);
el.scrim.addEventListener("click", closeDrawers);
document.querySelectorAll("[data-close-drawer]").forEach((button) => button.addEventListener("click", closeDrawers));

el.tabs.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (button) chooseCategory(button.dataset.category);
});
el.chips.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (button) chooseCategory(button.dataset.category, false);
});
el.sidebar.addEventListener("click", (event) => {
  const category = event.target.closest("[data-category]");
  const trend = event.target.closest("[data-trend]");
  if (category) {
    closeDrawers();
    chooseCategory(category.dataset.category);
  } else if (trend) {
    state.category = "All";
    state.search = "";
    state.maxPrice = null;
    state.wishlistOnly = false;
    state.trend = trend.dataset.trend;
    resetVisibleProducts();
    el.search.value = "";
    closeDrawers();
    renderCategories();
    renderProducts();
    document.querySelector("#collection").scrollIntoView({ behavior: "smooth" });
  }
});

el.grid.addEventListener("click", (event) => {
  const add = event.target.closest("[data-add]");
  const favorite = event.target.closest("[data-favorite]");
  const cardOpen = event.target.closest("[data-open-product]");
  const card = event.target.closest("[data-product-card]");
  if (add) {
    event.stopPropagation();
    addToCart(add.dataset.add);
  } else if (favorite) {
    event.stopPropagation();
    toggleFavorite(favorite.dataset.favorite);
  } else if (cardOpen || card) {
    openProduct(cardOpen?.dataset.openProduct || card.dataset.productCard);
  }
});
el.grid.addEventListener("keydown", (event) => {
  const card = event.target.closest("[data-product-card]");
  if (card && event.target === card && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    openProduct(card.dataset.productCard);
  }
});

el.detail.addEventListener("click", (event) => {
  const quantity = event.target.closest("[data-detail-quantity]");
  if (quantity) {
    state.detailQuantity = Math.max(1, Math.min(99, state.detailQuantity + Number(quantity.dataset.detailQuantity)));
    renderProductDetail();
    return;
  }
  if (event.target.closest("#detail-add")) {
    addToCart(state.detailProduct.id, state.detailQuantity);
    closeDialog(el.detailDialog);
  }
  if (event.target.closest("#detail-buy")) {
    addToCart(state.detailProduct.id, state.detailQuantity);
    closeDialog(el.detailDialog, startCheckout);
  }
  if (event.target.closest("#detail-wishlist")) toggleFavorite(state.detailProduct.id);
});
el.cartItems.addEventListener("click", (event) => {
  const quantity = event.target.closest("[data-quantity]");
  const remove = event.target.closest("[data-remove]");
  if (quantity) updateQuantity(quantity.dataset.id, Number(quantity.dataset.quantity));
  if (remove) {
    state.cart = state.cart.filter((item) => item.id !== remove.dataset.remove);
    saveJSON(CART_KEY, state.cart);
    renderCart();
  }
});

el.search.addEventListener("input", () => {
  state.search = el.search.value;
  state.trend = null;
  resetVisibleProducts();
  renderProducts();
});
el.searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.search = el.search.value;
  renderProducts();
  document.querySelector("#collection").scrollIntoView({ behavior: "smooth" });
});
el.sort.addEventListener("change", () => {
  state.sort = el.sort.value;
  renderProducts();
});
document.querySelector("#clear-filters").addEventListener("click", resetFilters);
document.querySelector("#empty-clear-filters").addEventListener("click", resetFilters);
el.loadMore.addEventListener("click", loadNextPage);
document.querySelector("#explore-button").addEventListener("click", () => document.querySelector("#collection").scrollIntoView({ behavior: "smooth" }));
document.querySelector("#continue-shopping").addEventListener("click", closeDrawers);
document.querySelector("#checkout-button").addEventListener("click", startCheckout);
el.checkoutContent.addEventListener("submit", (event) => {
  event.preventDefault();
  if (event.target.id === "shipping-form") {
    const shipping = validateShippingForm(event.target);
    if (!shipping) return;
    state.checkout.shipping = shipping;
    state.checkout.step = 2;
    renderCheckout();
  } else if (event.target.id === "payment-form") {
    savePaymentValues(event.target);
    if (validatePaymentForm(event.target)) placeOrder();
  }
});
el.checkoutContent.addEventListener("change", (event) => {
  if (event.target.name !== "payment" || !state.checkout) return;
  const form = event.target.form;
  savePaymentValues(form);
  state.checkout.payment = event.target.value;
  renderCheckout();
});
el.checkoutContent.addEventListener("click", (event) => {
  if (event.target.closest("#checkout-back") && state.checkout) {
    state.checkout.step = 1;
    renderCheckout();
  }
  if (event.target.closest("#checkout-done")) {
    closeDialog(el.checkoutDialog, () => { state.checkout = null; });
  }
});

document.querySelector(".promo-grid").addEventListener("click", (event) => {
  const promo = event.target.closest("[data-promo]");
  if (!promo) return;
  state.search = "";
  state.wishlistOnly = false;
  resetVisibleProducts();
  el.search.value = "";
  if (promo.dataset.promo === "under-100") {
    state.category = "All";
    state.maxPrice = 100;
    state.trend = null;
  } else {
    state.category = promo.dataset.promo;
    state.maxPrice = null;
    state.trend = null;
  }
  renderCategories();
  renderProducts();
  document.querySelector("#collection").scrollIntoView({ behavior: "smooth" });
});

document.querySelector("#account-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.querySelector("#account-name").value.trim();
  const email = document.querySelector("#account-email").value.trim();
  if (!name || !email) return;
  state.user = { name, email };
  saveJSON(USER_KEY, state.user);
  setAccountHeader();
  closeDialog(el.accountDialog);
  showToast(`Welcome${state.accountMode === "signup" ? " to Shopwise" : " back"}, ${name}.`);
});
document.querySelectorAll(".account-tab").forEach((tab) => tab.addEventListener("click", () => setAccountMode(tab.dataset.mode)));
document.querySelector("#orders-link").addEventListener("click", () => {
  closeDialog(el.accountDialog, openOrders);
});
document.querySelector("#wishlist-link").addEventListener("click", () => {
  closeDialog(el.accountDialog);
  state.wishlistOnly = true;
  state.category = "All";
  state.maxPrice = null;
  state.trend = null;
  resetVisibleProducts();
  renderCategories();
  renderProducts();
  document.querySelector("#collection").scrollIntoView({ behavior: "smooth" });
});
document.querySelector("#signout-link").addEventListener("click", () => {
  state.user = null;
  saveJSON(USER_KEY, null);
  setAccountHeader();
  closeDialog(el.accountDialog);
  showToast("You’ve been signed out.");
});
document.querySelector("#sidebar-account").addEventListener("click", () => { closeDrawers(); openAccount(); });
document.querySelector("#sidebar-wishlist").addEventListener("click", () => {
  closeDrawers();
  state.wishlistOnly = true;
  state.category = "All";
  state.maxPrice = null;
  state.trend = null;
  resetVisibleProducts();
  renderCategories();
  renderProducts();
  document.querySelector("#collection").scrollIntoView({ behavior: "smooth" });
});
document.querySelector("#sidebar-assistant").addEventListener("click", openAssistant);
document.querySelector("#orders-content").addEventListener("click", (event) => {
  if (event.target.closest("#orders-shop")) {
    closeDialog(el.ordersDialog, () => document.querySelector("#collection").scrollIntoView({ behavior: "smooth" }));
  }
});

document.querySelectorAll(".quick-prompts button").forEach((button) => button.addEventListener("click", () => sendChatMessage(button.textContent)));
el.chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendChatMessage(el.chatInput.value);
});
el.chatInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    el.chatForm.requestSubmit();
  }
});

document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => closeDialog(button.closest("dialog")));
});
document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog(dialog);
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog(dialog);
  });
  document.querySelector("#product-grid").addEventListener("pointermove", (event) => {
    const card = event.target.closest(".product-card");
    if (!card) return;
    const bounds = card.getBoundingClientRect();
    card.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
    card.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
  });
  document.querySelectorAll(".glass-dialog").forEach((dialog) => {
    dialog.addEventListener("pointermove", (event) => {
      const bounds = dialog.getBoundingClientRect();
      dialog.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
      dialog.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
    });
  });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.querySelector("dialog[open]")) closeDrawers();
});
window.addEventListener("resize", updateCategoryTabs);
document.querySelector("#brand-home").addEventListener("click", (event) => {
  event.preventDefault();
  resetFilters();
  window.scrollTo({ top: 0, behavior: "smooth" });
});
document.querySelector("#footer-home").addEventListener("click", (event) => {
  event.preventDefault();
  resetFilters();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

setAccountHeader();
renderCategories();
document.querySelectorAll(".reveal-section").forEach((section) => {
  if ("IntersectionObserver" in window) revealObserver.observe(section);
  else section.classList.add("is-visible");
});
fetchProducts();
