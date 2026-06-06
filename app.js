const STORAGE_KEY = "smart-shopping-list-v1";

const state = loadState();
let pendingPurchaseId = null;

const addForm = document.querySelector("#addForm");
const itemInput = document.querySelector("#itemInput");
const suggestPanel = document.querySelector("#suggestPanel");
const shoppingList = document.querySelector("#shoppingList");
const emptyState = document.querySelector("#emptyState");
const storeSummary = document.querySelector("#storeSummary");
const monthlySummary = document.querySelector("#monthlySummary");
const historyList = document.querySelector("#historyList");
const purchaseDialog = document.querySelector("#purchaseDialog");
const purchaseForm = document.querySelector("#purchaseForm");
const dialogTitle = document.querySelector("#dialogTitle");
const priceInput = document.querySelector("#priceInput");
const storeInput = document.querySelector("#storeInput");
const dateInput = document.querySelector("#dateInput");
const cancelPurchase = document.querySelector("#cancelPurchase");
const clearListButton = document.querySelector("#clearListButton");
const resetDataButton = document.querySelector("#resetDataButton");

addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addItems(itemInput.value);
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

function addItems(rawValue) {
  const names = rawValue
    .split(/[,\n\r]+/)
    .map((name) => normalizeName(name))
    .filter(Boolean);

  if (names.length === 0) return;

  for (const name of names) {
    state.items.push({
      id: crypto.randomUUID(),
      name,
      checked: false,
      createdAt: new Date().toISOString()
    });
  }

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
  renderMonthlySummary();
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

    const actions = document.createElement("div");
    actions.className = "item-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "edit-button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => editItem(item.id));
    actions.appendChild(editButton);

    const meta = document.createElement("div");
    meta.className = "item-meta";
    if (stats) {
      meta.innerHTML = `<strong>${formatPrice(stats.cheapest.price)} at ${escapeHtml(stats.cheapest.store)}</strong>Last bought: ${escapeHtml(stats.latest.store)}`;
    } else {
      meta.textContent = "No price history yet";
    }
    actions.appendChild(meta);

    li.append(main, actions);
    shoppingList.appendChild(li);
  }
}

function editItem(itemId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) return;

  const nextName = normalizeName(window.prompt("Edit item name", item.name) || "");
  if (!nextName) return;

  item.name = nextName;
  saveState();
  render();
}

function openPurchaseDialog(item) {
  const stats = getItemStats(item.name);
  dialogTitle.textContent = item.name;
  priceInput.value = stats?.latest.price ?? "";
  storeInput.value = stats?.latest.store ?? "";
  dateInput.value = getTodayInputValue();
  purchaseDialog.showModal();
  setTimeout(() => priceInput.focus(), 0);
}

function completePurchase() {
  const item = state.items.find((entry) => entry.id === pendingPurchaseId);
  if (!item) return;

  const price = Number(priceInput.value);
  const store = normalizeName(storeInput.value);
  const purchaseDate = dateInput.value;
  if (!Number.isFinite(price) || price < 0 || !store || !purchaseDate) return;

  state.history.unshift({
    id: crypto.randomUUID(),
    name: item.name,
    price,
    store,
    boughtAt: new Date(`${purchaseDate}T12:00:00`).toISOString()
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
    button.innerHTML = `<strong>${escapeHtml(name)}</strong><span>Last: ${escapeHtml(stats.latest.store)} - Cheapest: ${escapeHtml(stats.cheapest.store)} (${formatPrice(stats.cheapest.price)})</span>`;
    button.addEventListener("click", () => {
      itemInput.value = name;
      addItems(name);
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

function renderMonthlySummary() {
  const byMonth = new Map();
  for (const entry of state.history) {
    const monthKey = entry.boughtAt.slice(0, 7);
    const current = byMonth.get(monthKey) || { total: 0, count: 0 };
    current.total += entry.price;
    current.count += 1;
    byMonth.set(monthKey, current);
  }

  const rows = [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 6);

  monthlySummary.innerHTML = "";
  if (rows.length === 0) {
    monthlySummary.innerHTML = `<p class="muted-note">Monthly totals appear after purchases are saved.</p>`;
    return;
  }

  for (const [monthKey, data] of rows) {
    const div = document.createElement("div");
    div.className = "month-row";
    div.innerHTML = `<div><strong>${escapeHtml(formatMonth(monthKey))}</strong><span>${data.count} item${data.count === 1 ? "" : "s"}</span></div><strong>${formatPrice(data.total)}</strong>`;
    monthlySummary.appendChild(div);
  }
}

function renderHistory() {
  historyList.innerHTML = "";
  if (state.history.length === 0) {
    historyList.innerHTML = `<p class="muted-note">Your completed shopping will appear here.</p>`;
    return;
  }

  const byDate = new Map();
  const sortedHistory = [...state.history]
    .sort((a, b) => b.boughtAt.localeCompare(a.boughtAt))
    .slice(0, 30);

  for (const entry of sortedHistory) {
    const dateKey = entry.boughtAt.slice(0, 10);
    if (!byDate.has(dateKey)) byDate.set(dateKey, []);
    byDate.get(dateKey).push(entry);
  }

  for (const [dateKey, entries] of byDate.entries()) {
    const group = document.createElement("div");
    group.className = "history-date-group";

    const title = document.createElement("h3");
    title.textContent = formatFullDate(dateKey);
    group.appendChild(title);

    for (const entry of entries) {
      const div = document.createElement("div");
      div.className = "history-row";
      div.innerHTML = `<div><strong>${escapeHtml(entry.name)}</strong><span>${escapeHtml(entry.store)}</span></div><strong>${formatPrice(entry.price)}</strong>`;
      group.appendChild(div);
    }

    historyList.appendChild(group);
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

function formatFullDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date(`${value}T12:00:00`));
}

function formatMonth(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric"
  }).format(new Date(`${value}-01T12:00:00`));
}

function getTodayInputValue() {
  const today = new Date();
  const offsetDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
  return offsetDate.toISOString().slice(0, 10);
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
