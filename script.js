const API_BASE_URL = "http://localhost:3000";

async function fetchConfig() {
  try {
    const response = await fetch(`${API_BASE_URL}/config`);
    if (!response.ok) {
      throw new Error(`Erreur HTTP : ${response.status}`);
    }

    const config = await response.json();
    console.log("Configuration reçue :", config);

    // Une fois les données reçues, on appelle la fonction pour les afficher
    displayConfigInHtml(config);
  } catch (error) {
    console.error("Impossible de récupérer la config :", error);
    document.getElementById("salary-display").textContent =
      "Erreur de chargement";
  }
}

// Nouvelle fonction dédiée à l'affichage HTML
function displayConfigInHtml(config) {
  // 1. Afficher le salaire
  const salaryElement = document.getElementById("salary-display");
  salaryElement.textContent = `${config.salary} €`;

  // 2. Afficher les catégories sous forme de liste
  const listElement = document.getElementById("categories-list");

  // On vide la liste au cas où il y avait d'anciens éléments
  listElement.innerHTML = "";

  // Si aucune catégorie n'est encore configurée
  if (!config.categories || config.categories.length === 0) {
    listElement.innerHTML = "<li>Aucune catégorie définie pour le moment.</li>";
    return;
  }

  // On boucle sur chaque catégorie reçue de MongoDB
  config.categories.forEach((cat) => {
    // Calcul du montant théorique alloué en euros pour t'avancer sur le CSS/Calcul
    const amountEuros = (config.salary * cat.percentage) / 100;

    // Création d'un élément <li> à la volée
    const li = document.createElement("li");
    li.innerHTML = `<strong>${cat.name}</strong> : ${cat.percentage}% (soit ${amountEuros.toFixed(2)} €)`;

    // On l'ajoute dans notre <ul>
    listElement.appendChild(li);
  });
}

// Lancement automatique au chargement de la page
window.addEventListener("DOMContentLoaded", () => {
  fetchConfig();
});
