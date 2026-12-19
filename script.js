// =============================================================
// Budget Manager — front connecté à l'API NestJS (budget_manager)
// Routes utilisées :
//   GET    /dashboard?year&month
//   GET    /config?year&month
//   PUT    /config?year&month      { salary, percentages: { epargne } }
//   POST   /expenses               { year, month, title, amount, type }
//   GET    /expenses/all
//   GET    /expenses?id=
//   DELETE /expenses               { title }
// =============================================================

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

// savedConfig : { salary, epargne } tel qu'enregistré dans l'API pour le mois, ou null
// noConfig : true quand l'API n'a pas de configuration pour le mois affiché
const state = { expenses: [], savedConfig: null, noConfig: false };

// ---------- Sélecteurs ----------
const $ = (id) => document.getElementById(id);
const els = {
  apiStatus: $("api-status"),
  monthSelect: $("month-select"),
  yearInput: $("year-input"),
  prevMonth: $("prev-month"),
  nextMonth: $("next-month"),
  toast: $("toast"),
  dashboard: $("dashboard"),
  dashboardPeriod: $("dashboard-period"),
  configForm: $("config-form"),
  configSalary: $("config-salary"),
  configEpargne: $("config-epargne"),
  configEpargneRange: $("config-epargne-range"),
  configEpargneAmount: $("config-epargne-amount"),
  epargnePercentField: $("epargne-percent-field"),
  epargneAmountField: $("epargne-amount-field"),
  epargnePreview: $("epargne-preview"),
  configBadge: $("config-badge"),
  configDelete: $("config-delete"),
  configSave: $("config-save"),
  expenseForm: $("expense-form"),
  expenseTitle: $("expense-title"),
  expenseAmount: $("expense-amount"),
  expenseAdd: $("expense-add"),
  typeHint: $("type-hint"),
  expensesBody: $("expenses-body"),
  expensesTotal: $("expenses-total"),
  searchInput: $("search-input"),
  filterType: $("filter-type"),
  filterPeriod: $("filter-period"),
  detailDialog: $("detail-dialog"),
  detailContent: $("detail-content"),
  confirmConfigDialog: $("confirm-config-dialog"),
  confirmConfigContent: $("confirm-config-content"),
};

// ---------- Utilitaires ----------
const API_URL = "https://budget-manager-api-ncoo.onrender.com";
const apiBase = () => API_URL;
const getYear = () => Number(els.yearInput.value);
const getMonth = () => Number(els.monthSelect.value);
const periodQuery = () => `year=${getYear()}&month=${getMonth()}`;

const eur = (n) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
    Number(n) || 0,
  );

const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

function escapeHtml(str) {
  return String(str ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

let toastTimer;
function toast(message, type = "success") {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.className = `toast show ${type}`;
  toastTimer = setTimeout(() => (els.toast.className = "toast"), 3200);
}

async function api(path, options = {}) {
  const res = await fetch(`${apiBase()}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = data?.message ?? `Erreur ${res.status}`;
    const err = new Error(Array.isArray(msg) ? msg.join(", ") : msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

function setStatus(ok) {
  const label = ok ? "API connectée" : "API injoignable";
  // Seul le point de couleur est affiché ; le texte reste pour les lecteurs d'écran
  els.apiStatus.setAttribute("aria-label", label);
  els.apiStatus.className = `status ${ok ? "ok" : "ko"}`;
}

// ---------- Période ----------
function initPeriod() {
  els.monthSelect.innerHTML = MONTHS.map(
    (m, i) => `<option value="${i + 1}">${m}</option>`,
  ).join("");
  const now = new Date();
  els.monthSelect.value = now.getMonth() + 1;
  els.yearInput.value = now.getFullYear();
}

function shiftMonth(delta) {
  let m = getMonth() + delta;
  let y = getYear();
  if (m < 1) {
    m = 12;
    y--;
  }
  if (m > 12) {
    m = 1;
    y++;
  }
  els.monthSelect.value = m;
  els.yearInput.value = y;
  refreshAll();
}

// ---------- Tableau de bord ----------
async function loadDashboard() {
  els.dashboardPeriod.textContent = `${MONTHS[getMonth() - 1]} ${getYear()}`;
  try {
    const d = await api(`/dashboard?${periodQuery()}`);
    setStatus(true);
    state.noConfig = false;
    renderDashboard(d);
  } catch (err) {
    state.noConfig = false;
    if (err instanceof TypeError) {
      setStatus(false);
      els.dashboard.innerHTML = emptyState(
        "Impossible de joindre l'API. Elle sort peut-être de veille : réessayez dans une minute.",
      );
    } else {
      setStatus(true);
      // L'API renvoie une erreur 500 quand aucune config n'existe pour le mois
      state.noConfig = true;
      renderNoConfigDashboard();
    }
  }
}

// Sans configuration, on calcule le tableau de bord à partir des dépenses du mois
// (salaire et épargne à 0) pour quand même montrer qu'on est dans le négatif.
function renderNoConfigDashboard() {
  const y = getYear();
  const m = getMonth();
  const sum = (list) => list.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const fixes = sum(state.expenses.filter((e) => e.type === "FIXED"));
  const divers = sum(
    state.expenses.filter(
      (e) => e.type !== "FIXED" && e.year === y && e.month === m,
    ),
  );
  const notice =
    "Aucune configuration pour ce mois. Renseignez votre salaire et votre taux d'épargne ci-dessous.";
  if (fixes + divers <= 0) {
    els.dashboard.innerHTML = emptyState(notice);
    return;
  }
  renderDashboard({
    salary: 0,
    epargnePercentage: 0,
    totalEpargne: 0,
    totalChargesFixes: fixes,
    totalPlaisirsDepenses: divers,
    restePlaisir: -(fixes + divers),
  });
  els.dashboard.insertAdjacentHTML(
    "afterbegin",
    `<p class="notice">${escapeHtml(notice)}</p>`,
  );
}

function emptyState(text) {
  return `<p class="empty">${escapeHtml(text)}</p>`;
}

function renderDashboard(d) {
  const salary = Number(d.salary) || 0;
  const reste = Number(d.restePlaisir) || 0;
  const parts = [
    { key: "fixed", label: "Charges fixes", value: d.totalChargesFixes },
    {
      key: "saving",
      label: `Épargne (${d.epargnePercentage ?? 0} %)`,
      value: d.totalEpargne,
    },
    { key: "fun", label: "Divers dépensés", value: d.totalPlaisirsDepenses },
    { key: "left", label: "Reste divers", value: Math.max(reste, 0) },
  ];
  const pct = (v) => (salary > 0 ? Math.max(0, (Number(v) / salary) * 100) : 0);

  els.dashboard.innerHTML = `
    <div class="hero">
      <div>
        <div class="stat-label">Reste à dépenser</div>
        <div class="hero-value ${reste < 0 ? "negative" : ""}">${eur(reste)}</div>
        ${reste < 0 ? `<div class="warn">Budget dépassé de ${eur(-reste)}</div>` : ""}
      </div>
      <div class="hero-side">
        <div class="stat-label">Salaire</div>
        <div class="stat-value">${eur(salary)}</div>
      </div>
    </div>

    <div class="bar" role="img" aria-label="Répartition du salaire">
      ${parts.map((p) => `<span class="seg ${p.key}" style="width:${pct(p.value)}%" title="${escapeHtml(p.label)} : ${eur(p.value)}"></span>`).join("")}
    </div>

    <div class="stats">
      ${parts
        .map(
          (p, i) => `
        <div class="stat">
          <div class="stat-label"><span class="dot ${p.key}"></span>${escapeHtml(i === 3 ? "Reste divers" : p.label)}</div>
          <div class="stat-value">${eur(i === 3 ? reste : p.value)}</div>
          <div class="stat-sub">${pct(i === 3 ? Math.max(reste, 0) : p.value).toFixed(1)} % du salaire</div>
        </div>`,
        )
        .join("")}
    </div>`;
}

// ---------- Configuration ----------
async function loadConfig() {
  try {
    const cfg = await api(`/config?${periodQuery()}`);
    els.configSalary.value = cfg.salary ?? "";
    const epargne = (cfg.categories || []).find(
      (c) =>
        c.name
          ?.normalize("NFD")
          .replace(/\p{Diacritic}/gu, "")
          .toLowerCase() === "epargne",
    );
    state.savedConfig = {
      salary: Number(cfg.salary) || 0,
      epargne: Number(epargne?.percentage) || 0,
    };
    setEpargne(epargne?.percentage ?? 0);
    const date = cfg.updatedAt || cfg.createdAt;
    const label =
      cfg.updatedAt && cfg.updatedAt !== cfg.createdAt ? "modifiée" : "ajoutée";
    els.configBadge.textContent = date
      ? `Enregistrée · ${label} le ${new Date(date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}`
      : "Enregistrée";
    els.configBadge.className = "badge ok";
    els.configDelete.hidden = false;
  } catch {
    state.savedConfig = null;
    els.configSalary.value = "";
    setEpargne(20);
    els.configBadge.textContent = "À créer";
    els.configBadge.className = "badge ko";
    els.configDelete.hidden = true;
  }
}

function setEpargne(v) {
  const rounded = Math.round(Number(v) * 100) / 100;
  els.configEpargne.value = rounded;
  els.configEpargneRange.value = rounded;
  syncAmountFromPercent();
}

// ---------- Épargne : pourcentage <-> montant ----------
// Même calcul que l'API : épargne = (salaire - charges fixes) * % / 100
// Les charges fixes comptent pour tous les mois (cf. DashboardService).
const epargneMode = () =>
  document.querySelector('input[name="epargne-mode"]:checked').value;
const totalChargesFixes = () =>
  state.expenses
    .filter((e) => e.type === "FIXED")
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
const epargneBase = () =>
  (Number(els.configSalary.value) || 0) - totalChargesFixes();

function syncAmountFromPercent() {
  const amount =
    (Math.max(epargneBase(), 0) * Number(els.configEpargne.value || 0)) / 100;
  els.configEpargneAmount.value = Math.round(amount * 100) / 100;
  updateEpargnePreview();
}

function percentFromAmount() {
  const base = epargneBase();
  const amount = Number(els.configEpargneAmount.value || 0);
  return base > 0 ? (amount / base) * 100 : NaN;
}

// ---------- Saisie identique à la config enregistrée ----------
const round2 = (n) => Math.round(Number(n) * 100) / 100;

function isConfigUnchanged() {
  const saved = state.savedConfig;
  if (!saved) return false;
  if (round2(els.configSalary.value) !== round2(saved.salary)) return false;
  if (epargneMode() === "percent") {
    return round2(els.configEpargne.value) === round2(saved.epargne);
  }
  // En mode montant, on compare au montant correspondant au % enregistré
  const savedAmount = round2(
    (Math.max(epargneBase(), 0) * saved.epargne) / 100,
  );
  return round2(els.configEpargneAmount.value || 0) === savedAmount;
}

function updateSaveButton() {
  const unchanged = isConfigUnchanged();
  els.configSave.disabled = unchanged;
  els.configSave.title = unchanged
    ? "Aucune modification par rapport à la configuration enregistrée"
    : "";
}

function updateEpargnePreview() {
  updateSaveButton();
  const base = epargneBase();
  let epargne;
  if (base <= 0) {
    epargne = "Rien à épargner.";
  } else if (epargneMode() === "percent") {
    epargne = `Épargne : ${eur(els.configEpargneAmount.value)}`;
  } else {
    const pct = percentFromAmount();
    epargne =
      pct > 100
        ? "Le montant dépasse ce qui est disponible."
        : `Épargne : ${eur(els.configEpargneAmount.value)} (${pct.toFixed(2)} %)`;
  }
  const cols = [
    `Salaire : ${eur(els.configSalary.value)}`,
    `Charges fixes : ${eur(totalChargesFixes())}`,
    epargne,
  ];
  els.epargnePreview.replaceChildren(
    ...cols.map((text) => {
      const span = document.createElement("span");
      span.textContent = text;
      return span;
    }),
  );
}

function setEpargneMode(mode) {
  els.epargnePercentField.hidden = mode !== "percent";
  els.epargneAmountField.hidden = mode !== "amount";
  els.configEpargneAmount.required = mode === "amount";
  els.configEpargne.required = mode === "percent";
  updateEpargnePreview();
}

async function saveConfig(e) {
  e.preventDefault();
  if (isConfigUnchanged()) {
    return toast(
      "Aucune modification : la configuration est identique à celle enregistrée",
      "error",
    );
  }
  const salary = Number(els.configSalary.value);
  let epargne;
  if (epargneMode() === "amount") {
    if (epargneBase() <= 0)
      return toast(
        "Le salaire ne couvre pas les charges fixes : impossible d'épargner",
        "error",
      );
    epargne = Math.round(percentFromAmount() * 10000) / 10000;
  } else {
    epargne = Number(els.configEpargne.value);
  }
  if (!(epargne >= 0 && epargne <= 100)) {
    return toast(
      epargneMode() === "amount"
        ? `Le montant ne peut pas dépasser ${eur(epargneBase())}`
        : "L'épargne doit être entre 0 et 100 %",
      "error",
    );
  }
  const epargneAmount = (Math.max(epargneBase(), 0) * epargne) / 100;
  const confirmed = await confirmConfig([
    ["Période", `${MONTHS[getMonth() - 1]} ${getYear()}`],
    ["Salaire net", eur(salary)],
    ["Épargne", `${Math.round(epargne * 100) / 100} % · ${eur(epargneAmount)}`],
  ]);
  if (!confirmed) return;
  try {
    await api(`/config?${periodQuery()}`, {
      method: "PUT",
      body: JSON.stringify({ salary, percentages: { epargne } }),
    });
    toast("Configuration enregistrée");
    await Promise.all([loadConfig(), loadDashboard()]);
  } catch (err) {
    toast(`Erreur : ${err.message}`, "error");
  }
}

// Ouvre la popup de confirmation ; résout true si « Confirmer », false sinon (Annuler, Échap).
function confirmConfig(rows) {
  const dialog = els.confirmConfigDialog;
  els.confirmConfigContent.innerHTML = rows
    .map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`)
    .join("");
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => resolve(dialog.returnValue === "confirm"),
      { once: true },
    );
  });
}

async function deleteConfig() {
  const period = new Date(getYear(), getMonth() - 1).toLocaleDateString(
    "fr-FR",
    { month: "long", year: "numeric" },
  );
  if (!confirm(`Supprimer la configuration de ${period} ?`)) return;
  try {
    await api(`/config?${periodQuery()}`, { method: "DELETE" });
    toast("Configuration supprimée");
    await Promise.all([loadConfig(), loadDashboard()]);
  } catch (err) {
    toast(`Erreur : ${err.message}`, "error");
  }
}

// ---------- Dépenses ----------
async function loadExpenses() {
  try {
    state.expenses = (await api("/expenses/all")) || [];
  } catch {
    state.expenses = [];
  }
  renderExpenses();
  syncAmountFromPercent(); // les charges fixes changent le montant d'épargne
  if (state.noConfig) renderNoConfigDashboard(); // les dépenses ont pu arriver après le tableau de bord
}

function filteredExpenses() {
  const q = els.searchInput.value.trim().toLowerCase();
  const type = els.filterType.value;
  const onlyPeriod = els.filterPeriod.checked;
  const y = getYear();
  const m = getMonth();

  return (
    state.expenses
      .filter((e) => type === "all" || e.type === type)
      .filter((e) => !q || e.title?.toLowerCase().includes(q))
      // Les charges fixes s'appliquent à tous les mois (cf. DashboardService)
      .filter(
        (e) =>
          !onlyPeriod || e.type === "FIXED" || (e.year === y && e.month === m),
      )
      .sort((a, b) =>
        a.type === b.type
          ? new Date(b.date) - new Date(a.date)
          : a.type === "FIXED"
            ? -1
            : 1,
      )
  );
}

function renderExpenses() {
  const list = filteredExpenses();
  els.expensesTotal.textContent = eur(
    list.reduce((s, e) => s + (Number(e.amount) || 0), 0),
  );

  if (!list.length) {
    els.expensesBody.innerHTML = `<tr><td colspan="6" class="muted center">Aucune dépense</td></tr>`;
    return;
  }

  els.expensesBody.innerHTML = list
    .map((e) => {
      const fixed = e.type === "FIXED";
      const period = fixed
        ? "Tous les mois"
        : e.month
          ? `${MONTHS[e.month - 1]} ${e.year}`
          : "—";
      return `
      <tr>
        <td><button class="link" data-detail="${escapeHtml(e.id)}">${escapeHtml(e.title)}</button></td>
        <td class="num">${eur(e.amount)}</td>
        <td><span class="pill ${fixed ? "fixed" : "fun"}">${fixed ? "Charge fixe" : "Divers"}</span></td>
        <td>${period}</td>
        <td class="muted">${fmtDate(e.date)}</td>
        <td class="actions"><button class="btn btn-danger btn-sm" data-delete="${escapeHtml(e.title)}">Supprimer</button></td>
      </tr>`;
    })
    .join("");
}

function updateAddButton() {
  const amount = els.expenseAmount;
  els.expenseAdd.disabled =
    !els.expenseTitle.value.trim() || amount.value === "" || !amount.checkValidity();
}

async function addExpense(e) {
  e.preventDefault();
  const type = document.querySelector(
    'input[name="expense-type"]:checked',
  ).value;
  const body = {
    year: getYear(),
    month: getMonth(),
    title: els.expenseTitle.value.trim(),
    amount: Number(els.expenseAmount.value),
    type,
  };
  if (!body.title) return;
  try {
    await api("/expenses", { method: "POST", body: JSON.stringify(body) });
    toast(`« ${body.title} » ajoutée`);
    els.expenseForm.reset();
    updateAddButton();
    updateTypeHint();
    await Promise.all([loadExpenses(), loadDashboard()]);
  } catch (err) {
    toast(`Erreur : ${err.message}`, "error");
  }
}

async function deleteExpense(title) {
  const homonyms = state.expenses.filter((e) => e.title === title).length;
  const warning =
    homonyms > 1
      ? `\n\nAttention : ${homonyms} dépenses portent ce titre, l'API supprimera la première trouvée.`
      : "";
  if (!confirm(`Supprimer « ${title} » ?${warning}`)) return;
  try {
    await api("/expenses", {
      method: "DELETE",
      body: JSON.stringify({ title }),
    });
    toast(`« ${title} » supprimée`);
    await Promise.all([loadExpenses(), loadDashboard()]);
  } catch (err) {
    toast(`Erreur : ${err.message}`, "error");
  }
}

async function showDetail(id) {
  try {
    const e = await api(`/expenses?id=${encodeURIComponent(id)}`);
    const rows = [
      ["Titre", escapeHtml(e.title)],
      ["Montant", eur(e.amount)],
      ["Type", e.type === "FIXED" ? "Charge fixe" : "Divers"],
      ["Catégorie", escapeHtml(e.Category)],
      ["Période", e.month ? `${MONTHS[e.month - 1]} ${e.year}` : "—"],
      ["Date", fmtDate(e.date)],
      ["Identifiant", `<code>${escapeHtml(e.id)}</code>`],
    ];
    els.detailContent.innerHTML = rows
      .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
      .join("");
    els.detailDialog.showModal();
  } catch (err) {
    toast(`Erreur : ${err.message}`, "error");
  }
}

function updateTypeHint() {
  const type = document.querySelector(
    'input[name="expense-type"]:checked',
  ).value;
  els.typeHint.textContent =
    type === "FIXED"
      ? "Une charge fixe est déduite chaque mois (loyer, abonnements…)."
      : "Comptée uniquement pour le mois sélectionné.";
}

// ---------- Orchestration ----------
function refreshAll() {
  return Promise.all([loadDashboard(), loadConfig(), loadExpenses()]);
}

function bindEvents() {
  els.monthSelect.addEventListener("change", refreshAll);
  els.yearInput.addEventListener("change", refreshAll);
  els.prevMonth.addEventListener("click", () => shiftMonth(-1));
  els.nextMonth.addEventListener("click", () => shiftMonth(1));

  els.configForm.addEventListener("submit", saveConfig);
  els.configDelete.addEventListener("click", deleteConfig);
  els.configEpargneRange.addEventListener("input", () => {
    els.configEpargne.value = els.configEpargneRange.value;
    syncAmountFromPercent();
  });
  els.configEpargne.addEventListener("input", () => {
    els.configEpargneRange.value = els.configEpargne.value;
    syncAmountFromPercent();
  });
  els.configEpargneAmount.addEventListener("input", () => {
    const pct = percentFromAmount();
    if (pct >= 0 && pct <= 100) {
      els.configEpargne.value = Math.round(pct * 100) / 100;
      els.configEpargneRange.value = els.configEpargne.value;
    }
    updateEpargnePreview();
  });
  els.configSalary.addEventListener("input", () =>
    epargneMode() === "percent"
      ? syncAmountFromPercent()
      : updateEpargnePreview(),
  );
  document
    .querySelectorAll('input[name="epargne-mode"]')
    .forEach((r) =>
      r.addEventListener("change", () => setEpargneMode(r.value)),
    );

  els.expenseForm.addEventListener("submit", addExpense);
  els.expenseTitle.addEventListener("input", updateAddButton);
  els.expenseAmount.addEventListener("input", updateAddButton);
  updateAddButton();
  document
    .querySelectorAll('input[name="expense-type"]')
    .forEach((r) => r.addEventListener("change", updateTypeHint));

  els.searchInput.addEventListener("input", renderExpenses);
  els.filterType.addEventListener("change", renderExpenses);
  els.filterPeriod.addEventListener("change", renderExpenses);

  els.expensesBody.addEventListener("click", (e) => {
    const del = e.target.closest("[data-delete]");
    if (del) return deleteExpense(del.dataset.delete);
    const det = e.target.closest("[data-detail]");
    if (det) return showDetail(det.dataset.detail);
  });
}

// ---------- Démarrage ----------
initPeriod();
bindEvents();
refreshAll();
