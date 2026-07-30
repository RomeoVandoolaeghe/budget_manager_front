// ---------- Configuration & état ----------
const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const state = {
  expenses: [],
};

// ---------- Sélecteurs ----------
const $ = (id) => document.getElementById(id);

const els = {
  apiUrl: $("api-url"),
  apiStatus: $("api-status"),
  monthSelect: $("month-select"),
  yearInput: $("year-input"),
  reloadBtn: $("reload-btn"),
  toast: $("toast"),
  dashboard: $("dashboard"),
  dashboardPeriod: $("dashboard-period"),
  configForm: $("config-form"),
  configSalary: $("config-salary"),
  configEpargne: $("config-epargne"),
  configLoadBtn: $("config-load-btn"),
  expenseForm: $("expense-form"),
  expenseTitle: $("expense-title"),
  expenseAmount: $("expense-amount"),
  expenseIsFixed: $("expense-isfixed"),
  expensesBody: $("expenses-body"),
  expensesReloadBtn: $("expenses-reload-btn"),
  searchInput: $("search-input"),
  filterType: $("filter-type"),
};

// ---------- Utilitaires ----------
const apiBase = () => els.apiUrl.value.replace(/\/$/, "");
const getYear = () => Number(els.yearInput.value);
const getMonth = () => Number(els.monthSelect.value);

const eur = (n) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
    Number(n) || 0,
  );

function escapeHtml(str) {
  return String(str ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

let toastTimer;
function toast(message, type = "success") {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.className = `toast show ${type}`;
  toastTimer = setTimeout(() => {
    els.toast.className = "toast";
  }, 3200);
}

async function api(path, options = {}) {
  const res = await fetch(`${apiBase()}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = data?.message ? data.message : `Erreur ${res.status}`;
    throw new Error(Array.isArray(msg) ? msg.join(", ") : msg);
  }
  return data;
}

// ---------- Vérification de connexion ----------
async function checkConnection() {
  els.apiStatus.textContent = "Connexion…";
  els.apiStatus.className = "status";
  try {
    await fetch(`${apiBase()}/`);
    els.apiStatus.textContent = "API connectée";
    els.apiStatus.className = "status ok";
    return true;
  } catch {
    els.apiStatus.textContent = "API injoignable";
    els.apiStatus.className = "status ko";
    return false;
  }
}

// ---------- Tableau de bord ----------
async function loadDashboard() {
  els.dashboardPeriod.textContent = `${MONTHS[getMonth() - 1]} ${getYear()}`;
  els.dashboard.innerHTML = `<p class="muted">Chargement…</p>`;
  try {
    const d = await api(`/dashboard?year=${getYear()}&month=${getMonth()}`);
    els.dashboard.innerHTML = `
      ${statCard("Salaire", eur(d.salary), "accent")}
      ${statCard("Charges fixes", eur(d.totalChargesFixes), "warning")}
      ${statCard("Épargne (" + (d.epargnePercentage ?? 0) + "%)", eur(d.totalEpargne), "success")}
      ${statCard("Plaisirs dépensés", eur(d.totalPlaisirsDepenses), "danger")}
      ${statCard("Reste plaisir", eur(d.restePlaisir), d.restePlaisir < 0 ? "danger" : "success")}
    `;
  } catch (err) {
    els.dashboard.innerHTML = `<p class="muted">Aucune donnée pour ce mois-ci.</p>`;
  }
}

function statCard(label, value, variant = "") {
  return `
    <div class="stat ${variant}">
      <div class="stat-label">${escapeHtml(label)}</div>
      <div class="stat-value">${escapeHtml(value)}</div>
    </div>`;
}

// ---------- Configuration ----------
async function loadConfig() {
  try {
    const cfg = await api(`/config?year=${getYear()}&month=${getMonth()}`);
    els.configSalary.value = cfg.salary ?? "";
    const epargne = (cfg.categories || []).find((c) =>
      c.name?.toLowerCase().includes("epargne"),
    );
    els.configEpargne.value = epargne ? epargne.percentage : "";
  } catch {
    els.configSalary.value = "";
    els.configEpargne.value = "";
  }
}

async function saveConfig(e) {
  e.preventDefault();
  try {
    await api(`/config?year=${getYear()}&month=${getMonth()}`, {
      method: "PUT",
      body: JSON.stringify({
        salary: Number(els.configSalary.value),
        percentages: { epargne: Number(els.configEpargne.value) },
      }),
    });
    toast("Configuration enregistrée");
    loadDashboard();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ---------- Dépenses ----------
async function loadExpenses() {
  els.expensesBody.innerHTML = `<tr><td colspan="7" class="muted center">Chargement…</td></tr>`;
  try {
    const data = await api(`/expenses/all`);
    state.expenses = Array.isArray(data) ? data : [];
    renderExpenses();
  } catch (err) {
    els.expensesBody.innerHTML = `<tr><td colspan="7" class="muted center">${escapeHtml(err.message)}</td></tr>`;
  }
}

function isFixedExpense(exp) {
  if (typeof exp.isFixed === "boolean") return exp.isFixed;
  if (exp.type) return String(exp.type).toUpperCase() === "FIXED";
  return /charge/i.test(exp.Category || exp.category || "");
}

function renderExpenses() {
  const search = els.searchInput.value.trim().toLowerCase();
  const filter = els.filterType.value;

  const rows = state.expenses.filter((exp) => {
    const matchSearch =
      !search || (exp.title || "").toLowerCase().includes(search);
    const fixed = isFixedExpense(exp);
    const matchType =
      filter === "all" ||
      (filter === "fixed" && fixed) ||
      (filter === "variable" && !fixed);
    return matchSearch && matchType;
  });

  if (rows.length === 0) {
    els.expensesBody.innerHTML = `<tr><td colspan="7" class="muted center">Aucune dépense</td></tr>`;
    return;
  }

  els.expensesBody.innerHTML = rows
    .map((exp) => {
      const fixed = isFixedExpense(exp);
      const period =
        exp.month && exp.year ? `${MONTHS[exp.month - 1]} ${exp.year}` : "—";
      const date = exp.date
        ? new Date(exp.date).toLocaleDateString("fr-FR")
        : "—";
      return `
        <tr>
          <td>${escapeHtml(exp.title)}</td>
          <td>${eur(exp.amount)}</td>
          <td><span class="tag ${fixed ? "fixed" : "variable"}">${fixed ? "Charge fixe" : "Plaisir"}</span></td>
          <td>${escapeHtml(exp.Category || exp.category || "—")}</td>
          <td>${escapeHtml(period)}</td>
          <td>${escapeHtml(date)}</td>
          <td><button class="btn-danger" data-title="${escapeHtml(exp.title)}" title="Supprimer">✕</button></td>
        </tr>`;
    })
    .join("");
}

async function createExpense(e) {
  e.preventDefault();
  try {
    await api(`/expenses`, {
      method: "POST",
      body: JSON.stringify({
        year: getYear(),
        month: getMonth(),
        title: els.expenseTitle.value.trim(),
        amount: Number(els.expenseAmount.value),
        type: els.expenseIsFixed.checked ? "FIXED" : "VARIABLE",
      }),
    });
    toast("Dépense ajoutée");
    els.expenseForm.reset();
    await loadExpenses();
    loadDashboard();
  } catch (err) {
    toast(err.message, "error");
  }
}

async function deleteExpense(title) {
  if (!confirm(`Supprimer la dépense « ${title} » ?`)) return;
  try {
    await api(`/expenses`, {
      method: "DELETE",
      body: JSON.stringify({ title }),
    });
    toast("Dépense supprimée");
    await loadExpenses();
    loadDashboard();
  } catch (err) {
    toast(err.message, "error");
  }
}

// ---------- Chargement global ----------
async function reloadAll() {
  const ok = await checkConnection();
  if (!ok) {
    toast("Impossible de joindre l'API", "error");
    return;
  }
  await Promise.all([loadDashboard(), loadConfig(), loadExpenses()]);
}

// ---------- Initialisation ----------
function init() {
  MONTHS.forEach((name, i) => {
    const opt = document.createElement("option");
    opt.value = i + 1;
    opt.textContent = name;
    els.monthSelect.appendChild(opt);
  });

  const now = new Date();
  els.monthSelect.value = now.getMonth() + 1;
  els.yearInput.value = now.getFullYear();

  els.reloadBtn.addEventListener("click", reloadAll);
  els.configForm.addEventListener("submit", saveConfig);
  els.configLoadBtn.addEventListener("click", loadConfig);
  els.expenseForm.addEventListener("submit", createExpense);
  els.expensesReloadBtn.addEventListener("click", loadExpenses);
  els.searchInput.addEventListener("input", renderExpenses);
  els.filterType.addEventListener("change", renderExpenses);
  els.apiUrl.addEventListener("change", reloadAll);

  els.expensesBody.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-title]");
    if (btn) deleteExpense(btn.dataset.title);
  });

  reloadAll();
}

document.addEventListener("DOMContentLoaded", init);
