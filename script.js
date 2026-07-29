const API_URL = 'http://localhost:3000';

// Éléments du DOM
const monthSelect = document.getElementById('select-month');
const yearInput = document.getElementById('input-year');
const form = document.getElementById('expense-form');

// Charger le dashboard au démarrage
document.addEventListener('DOMContentLoaded', () => {
  loadDashboard();
  monthSelect.addEventListener('change', loadDashboard);
  yearInput.addEventListener('change', loadDashboard);
});

// 1. Récupération des données du Dashboard
async function loadDashboard() {
  const month = monthSelect.value;
  const year = yearInput.value;

  try {
    const res = await fetch(`${API_URL}/dashboard?year=${year}&month=${month}`);
    const data = await res.json();

    // Mise à jour de l'affichage avec la structure exacte de ton API
    document.getElementById('dash-salary').textContent = `${data.salary || 0} €`;
    document.getElementById('dash-fixed').textContent = `${data.totalChargesFixes || 0} €`;
    
    // Plaisir : Dépensés / Reste
    document.getElementById('dash-plaisir').textContent = `${data.totalPlaisirsDepenses || 0} €`;
    document.getElementById('dash-plaisir-remaining').textContent = `Reste : ${data.restePlaisir || 0} €`;

    // Épargne calculée
    document.getElementById('dash-epargne').textContent = `${data.totalEpargne || 0} € (${data.epargnePercentage || 0}%)`;
    
    // Reste à vivre (si tu as un champ dédié ou si c'est le reste plaisir)
    document.getElementById('dash-remaining').textContent = `${data.restePlaisir || 0} €`;

    // Recharger la liste brute des dépenses
    loadExpensesList();
  } catch (error) {
    console.error('Erreur lors du chargement du Dashboard:', error);
  }
}

// 2. Récupération de la liste complète des dépenses
async function loadExpensesList() {
  try {
    const res = await fetch(`${API_URL}/expenses/all`);
    const expenses = await res.json();
    renderExpensesList(expenses);
  } catch (error) {
    console.error('Erreur lors du chargement des dépenses:', error);
  }
}

// 3. Ajouter une dépense via le Formulaire
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const title = document.getElementById('exp-title').value;
  const amount = parseFloat(document.getElementById('exp-amount').value);
  const isFixed = document.getElementById('exp-is-fixed').checked;
  const month = parseInt(monthSelect.value);
  const year = parseInt(yearInput.value);

  // Payload JSON
  const payload = { title, amount, isFixed };
  
  // Si ce n'est pas une charge fixe, on assigne le mois et l'année
  if (!isFixed) {
    payload.month = month;
    payload.year = year;
  }

  try {
    const res = await fetch(`${API_URL}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      form.reset();
      loadDashboard(); // Recharger le dashboard
    }
  } catch (err) {
    console.error('Erreur d’ajout:', err);
  }
});

// 4. Affichage de la liste des dépenses
function renderExpensesList(expenses) {
  const list = document.getElementById('expenses-list');
  list.innerHTML = '';

  if (!Array.isArray(expenses)) return;

  expenses.forEach((exp) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <span>
        <strong>${exp.title}</strong>
        <span class="badge ${exp.isFixed ? 'fixed' : 'plaisir'}">
          ${exp.isFixed ? 'Fixe' : 'Plaisir'}
        </span>
      </span>
      <span>${exp.amount} €</span>
    `;
    list.appendChild(li);
  });
}