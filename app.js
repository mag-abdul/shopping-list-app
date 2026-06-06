const STORAGE_KEY = "smart-shopping-list-v1";

const state = loadState();
let pendingPurchaseId = null;

const addForm = document.querySelector("#addForm");
const itemInput = document.querySelector("#itemInput");
const suggestPanel = document.querySelector("#suggestPanel");
const shoppingList = document.querySelector("#shoppingList");
const emptyState = document.querySelector("#emptyState");
const storeSummary = document.querySelector("#storeSummary");
const historyList = document.querySelector("#historyList");
const purchaseDialog = document.querySelector("#purchaseDialog");
const purchaseForm = document.querySelector("#purchaseForm");
const dialogTitle = document.querySelector("#dialogTitle");
const priceInput = document.querySelector("#priceInput");
const storeInput = document.querySelector("#storeInput");
const cancelPurchase = document.querySelector("#cancelPurchase");
const clearListButton = document.querySelector("#clearListButton");
const resetDataButton = document.querySelector("#resetDataButton");

addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addItem(itemInput.value);
});

itemInput.addEventListener("input", () => renderSuggestions(itemInput.value));
itemInput.addEventListener("focus", () => renderSuggestions(itemInput.value));

document.addEventListener("click", (event) => {
  if (!event.target.closest(".add-form")) {
    hideSuggestions();
  }
});

purchaseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  completePurchase();
});

cancelPurchase.addEventListener("click", () => {
  pendingPurchaseId = null;
  purchaseDialog.close();
});

clearListButton.addEventListener("click", () => {
  const checkedItems = state.items.filter((item) => item.checked);
  if (checkedItems.length === 0) return;
  pendingPurchaseId = checkedItems[0].id;
  openPurchaseDialog(checkedItems[0]);
});

resetDataButton.addEventListener("click", () => {
  state.items = [];
  state.history = [];
  pendingPurchaseId = null;
  purchaseDialog.close();
  saveState();
  render();
});

function loadState() {
  const fallback = { items: [], history: [] };
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || fallback;
  } catch {
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function addItem(rawName) {
  const name = normalizeName(rawName);
  if (!name) return;

  state.items.push({
    id: crypto.randomUUID(),
    name,
    checked: false,
    createdAt: new Date().toISOString()
  });

  itemInput.value = "";
  hideSuggestions();
  saveState();
  render();
}

function normalizeName(value) {
  return value.trim().replace(/\s+/g, " ");
}

function getItemStats(itemName) {
  const matches = state.history.filter((entry) => sameItem(entry.name, itemName));
  if (matches.length === 0) {
    return null;
  }

  const latest = [...matches].sort((a, b) => b.boughtAt.localeCompare(a.boughtAt))[0];
  const cheapest = [...matches].sort((a, b) => a.price - b.price)[0];
  return { latest, cheapest, count: matches.length };
}

function sameItem(a, b) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function render() {
  renderList();
  renderStoreSummary();
  renderHistory();
}

function renderList() {
  shoppingList.innerHTML = "";
  emptyState.hidden = state.items.length > 0;

  for (const item of state.items) {
    const stats = getItemStats(item.name);
    const li = document.createElement("li");
    li.className = "shopping-item";

    const main = document.createElement("div");
    main.className = "item-main";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = item.checked;
    checkbox.ariaLabel = `Bought ${item.name}`;
    checkbox.addEventListener("change", () => {
      item.checked = checkbox.checked;
      saveState();
      if (checkbox.checked) {
        pendingPurchaseId = item.id;
        openPurchaseDialog(item);
      }
      renderList();
    });

    const name = document.createElement("div");
    name.className = "item-name";
    name.textContent = item.name;

    main.append(checkbox, name);

    const meta = document.createElement("div");
    meta.className = "item-meta";
    if (stats) {
      meta.innerHTML = `<strong>${formatPrice(stats.cheapest.price)} at ${escapeHtml(stats.cheapest.store)}</strong>Last bought: ${escapeHtml(stats.latest.store)}`;
    } else {
      meta.textContent = "No price history yet";
    }

    li.append(main, meta);
    shoppingList.appendChild(li);
  }
}

function openPurchaseDialog(item) {
  const stats = getItemStats(item.name);
  dialogTitle.textContent = item.name;
  priceInput.value = stats?.latest.price ?? "";
  storeInput.value = stats?.latest.store ?? "";
  purchaseDialog.showModal();
  setTimeout(() => priceInput.focus(), 0);
}

function completePurchase() {
  const item = state.items.find((entry) => entry.id === pendingPurchaseId);
  if (!item) return;

  const price = Number(priceInput.value);
  const store = normalizeName(storeInput.value);
  if (!Number.isFinite(price) || price < 0 || !store) return;

  state.history.unshift({
    id: crypto.randomUUID(),
    name: item.name,
    price,
    store,
    boughtAt: new Date().toISOString()
  });

  state.items = state.items.filter((entry) => entry.id !== item.id);
  pendingPurchaseId = null;
  purchaseForm.reset();
  purchaseDialog.close();
  saveState();
  render();
}

function renderSuggestions(query) {
  const normalized = query.trim().toLowerCase();
  const names = [...new Set(state.history.map((entry) => entry.name))]
    .filter((name) => !normalized || name.toLowerCase().includes(normalized))
    .slice(0, 6);

  if (names.length === 0) {
    hideSuggestions();
    return;
  }

  suggestPanel.innerHTML = "";
  for (const name of names) {
    const stats = getItemStats(name);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion";
    button.innerHTML = `<strong>${escapeHtml(name)}</strong><span>Last: ${escapeHtml(stats.latest.store)} · Cheapest: ${escapeHtml(stats.cheapest.store)} (${formatPrice(stats.cheapest.price)})</span>`;
    button.addEventListener("click", () => {
      itemInput.value = name;
      addItem(name);
    });
    suggestPanel.appendChild(button);
  }
  suggestPanel.hidden = false;
}

function hideSuggestions() {
  suggestPanel.hidden = true;
  suggestPanel.innerHTML = "";
}

function renderStoreSummary() {
  const byStore = new Map();
  for (const entry of state.history) {
    const current = byStore.get(entry.store) || { total: 0, count: 0 };
    current.total += entry.price;
    current.count += 1;
    byStore.set(entry.store, current);
  }

  const rows = [...byStore.entries()]
    .map(([store, data]) => ({ store, average: data.total / data.count, count: data.count }))
    .sort((a, b) => a.average - b.average)
    .slice(0, 5);

  storeSummary.innerHTML = "";
  if (rows.length === 0) {
    storeSummary.innerHTML = `<p class="muted-note">Stores appear after you save bought items.</p>`;
    return;
  }

  for (const row of rows) {
    const div = document.createElement("div");
    div.className = "store-row";
    div.innerHTML = `<div><strong>${escapeHtml(row.store)}</strong><span>${row.count} purchase${row.count === 1 ? "" : "s"}</span></div><strong>${formatPrice(row.average)} avg</strong>`;
    storeSummary.appendChild(div);
  }
}

function renderHistory() {
  historyList.innerHTML = "";
  if (state.history.length === 0) {
    historyList.innerHTML = `<p class="muted-note">Your completed shopping will appear here.</p>`;
    return;
  }

  for (const entry of state.history.slice(0, 8)) {
    const div = document.createElement("div");
    div.className = "history-row";
    div.innerHTML = `<div><strong>${escapeHtml(entry.name)}</strong><span>${escapeHtml(entry.store)} · ${formatDate(entry.boughtAt)}</span></div><strong>${formatPrice(entry.price)}</strong>`;
    historyList.appendChild(div);
  }
}

function formatPrice(value) {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric"
  }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

render();
