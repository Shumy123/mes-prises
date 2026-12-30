import {
  afficherHeure, afficherJour, bilan, cleJour, cleMedicament, decaler, depuisCsv, depuisLien,
  moment, nomComplet, nouvelles, plusRecentDabord, prochePrise, regrouper, versCsv,
} from './journal.js';

const CLE = 'mes-prises.journal';
const CLE_BOUTONS = 'mes-prises.boutons';
const $ = (id) => document.getElementById(id);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const aujourdhui = () => cleJour(new Date());
const quand = (p) => `${afficherJour(p.date, aujourdhui(), true)} à ${afficherHeure(p.heure)}`;

function creer(balise, props = {}, ...enfants) {
  const el = Object.assign(document.createElement(balise), props);
  el.append(...enfants);
  return el;
}

// --- Enregistrement sur le téléphone ---

function charger() {
  const brut = localStorage.getItem(CLE);
  if (!brut) return [];
  try {
    const lu = JSON.parse(brut);
    if (Array.isArray(lu)) return lu;
  } catch { /* traité ci-dessous */ }
  // Journal illisible : on en garde une copie avant de repartir de zéro.
  localStorage.setItem(`${CLE}.illisible`, brut);
  return [];
}

let prises = charger();

/** Boutons fixes choisis par la personne, toujours en tête de l'écran Noter. */
function chargerBoutons() {
  try {
    const lu = JSON.parse(localStorage.getItem(CLE_BOUTONS));
    return Array.isArray(lu) ? lu : [];
  } catch {
    return [];
  }
}
let boutons = chargerBoutons();

/** Enregistre d'abord : l'écran n'affiche jamais une prise qui n'est pas gardée. */
function enregistrer(suivantes) {
  try {
    localStorage.setItem(CLE, JSON.stringify(suivantes));
  } catch {
    informer("Impossible d'enregistrer : le stockage du téléphone est plein ou bloqué.");
    return false;
  }
  prises = suivantes;
  afficher();
  return true;
}

// --- Message en bas d'écran ---

let minuterie;
function informer(texte, action, faire) {
  const boite = $('message');
  const bouton = boite.querySelector('button');
  boite.querySelector('span').textContent = texte;
  bouton.hidden = !action;
  bouton.textContent = action || '';
  bouton.onclick = () => { boite.classList.remove('visible'); faire(); };
  boite.classList.add('visible');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => boite.classList.remove('visible'), action ? 8000 : 4000);
}

function ajouter(p, malgreDoublon = false) {
  const doublon = prochePrise(prises, p);
  if (doublon && !malgreDoublon) {
    informer(`${nomComplet(p)} est déjà noté ${quand(doublon)}.`, 'Noter encore', () => ajouter(p, true));
    return false;
  }
  const nouvelle = { id: crypto.randomUUID(), ...p };
  if (!enregistrer([...prises, nouvelle])) return false;
  informer(`${nomComplet(p)} noté ${quand(p)}.`, 'Annuler', () => enregistrer(prises.filter((q) => q.id !== nouvelle.id)));
  return true;
}

// --- Formulaires ---

const lire = (prefixe) => ({
  date: $(`${prefixe}-date`).value,
  heure: $(`${prefixe}-heure`).value,
  medicament: $(`${prefixe}-medicament`).value.trim(),
  dose: $(`${prefixe}-dose`).value.trim(),
  remarque: $(`${prefixe}-remarque`).value.trim(),
});

function verifierNom(prefixe) {
  const champ = $(`${prefixe}-medicament`);
  champ.setCustomValidity(champ.value.trim() ? '' : 'Indique le nom du médicament.');
  return champ.reportValidity();
}

// Tant que le jour et l'heure ne sont pas changés à la main, ils suivent l'horloge.
let momentTouche = false;
function proposerMaintenant() {
  if (momentTouche) return;
  const { date, heure } = moment(new Date());
  $('f-date').value = date;
  $('f-heure').value = heure;
}

for (const id of ['f-date', 'f-heure']) $(id).addEventListener('change', () => { momentTouche = true; });
for (const id of ['f-medicament', 'm-medicament']) $(id).addEventListener('input', (e) => e.target.setCustomValidity(''));

$('formulaire').addEventListener('submit', (e) => {
  e.preventDefault();
  proposerMaintenant();
  if (!verifierNom('f') || !ajouter(lire('f'))) return;
  e.target.reset();
  document.activeElement?.blur();
  momentTouche = false;
  proposerMaintenant();
});

let enModification;
function ouvrir(p) {
  enModification = p.id;
  for (const champ of ['medicament', 'dose', 'date', 'heure', 'remarque']) $(`m-${champ}`).value = p[champ];
  $('modifier').showModal();
}

$('form-modif').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!verifierNom('m')) return;
  const change = lire('m');
  $('modifier').close();
  if (enregistrer(prises.map((p) => (p.id === enModification ? { ...p, ...change } : p)))) informer('Prise modifiée.');
});
$('m-fermer').addEventListener('click', () => $('modifier').close());
$('m-supprimer').addEventListener('click', () => {
  const supprimee = prises.find((p) => p.id === enModification);
  $('modifier').close();
  if (enregistrer(prises.filter((p) => p !== supprimee))) {
    informer('Prise supprimée.', 'Annuler', () => enregistrer([...prises, supprimee]));
  }
});

// --- Export et import ---

async function partager(donnees, secours) {
  if (navigator.canShare?.(donnees)) {
    try {
      await navigator.share(donnees);
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  await secours();
}

$('exporter').addEventListener('click', () => {
  const nom = `prises-${aujourdhui()}.csv`;
  // La marque de début permet à Excel de lire les accents.
  const fichier = new File([`\uFEFF${versCsv(prises)}`], nom, { type: 'text/csv' });
  partager({ files: [fichier] }, () => {
    const url = URL.createObjectURL(fichier);
    creer('a', { href: url, download: nom }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
});

$('importer').addEventListener('click', () => $('choix-fichier').click());
$('choix-fichier').addEventListener('change', async (e) => {
  const [fichier] = e.target.files;
  if (!fichier) return;
  try {
    const { prises: lues, ignorees } = depuisCsv(await fichier.text());
    const ajouts = nouvelles(prises, lues).map((p) => ({ id: crypto.randomUUID(), ...p }));
    const reste = ignorees ? ` ${pluriel(ignorees, 'ligne')} illisible${ignorees > 1 ? 's' : ''}.` : '';
    if (!ajouts.length) informer(`Rien de nouveau dans ce fichier.${reste}`);
    else if (enregistrer([...prises, ...ajouts])) {
      const ids = new Set(ajouts.map((p) => p.id));
      informer(`${pluriel(ajouts.length, 'prise')} ajoutée${ajouts.length > 1 ? 's' : ''}.${reste}`, 'Annuler',
        () => enregistrer(prises.filter((p) => !ids.has(p.id))));
    }
  } catch (erreur) {
    informer(erreur.message);
  } finally {
    e.target.value = '';
  }
});

// --- Lien de transfert ---

function lireLien() {
  const code = /^#ajout=(.+)$/.exec(location.hash)?.[1];
  if (!code) return;
  history.replaceState(null, '', location.pathname);
  let recu;
  try {
    recu = depuisLien(code);
  } catch {
    informer('Ce lien est incomplet ou abîmé.');
    return;
  }
  const ajouts = nouvelles(prises, recu.prises);
  const presents = new Set(boutons.map(cleMedicament));
  const boutonsAjoutes = recu.boutons.filter((b) => !presents.has(cleMedicament(b)));
  if (!ajouts.length && !boutonsAjoutes.length) {
    informer("Tout le contenu de ce lien est déjà dans l'appli.");
    return;
  }
  const lignes = [
    ...boutonsAjoutes.map((b) => `Bouton rapide : ${nomComplet(b)}`),
    ...ajouts.map((p) => `Prise : ${nomComplet(p)}, ${quand(p)}`),
  ];
  $('contenu-transfert').replaceChildren(...lignes.map((t) => creer('p', {}, t)));
  $('form-transfert').onsubmit = (e) => {
    e.preventDefault();
    $('transfert').close();
    try {
      localStorage.setItem(CLE_BOUTONS, JSON.stringify([...boutons, ...boutonsAjoutes]));
    } catch {
      informer("Impossible d'enregistrer : le stockage du téléphone est plein ou bloqué.");
      return;
    }
    boutons = chargerBoutons();
    if (enregistrer([...prises, ...ajouts.map((p) => ({ id: crypto.randomUUID(), ...p }))])) informer("C'est ajouté.");
  };
  $('transfert').showModal();
}
$('t-fermer').addEventListener('click', () => $('transfert').close());
window.addEventListener('hashchange', lireLien);

// --- Affichage ---

const noterMaintenant = (m) => ajouter({ ...moment(new Date()), medicament: m.medicament, dose: m.dose, remarque: '' });


function afficherNoter() {
  // À la même minute, la prise notée en dernier passe devant.
  const triees = [...prises].reverse().sort(plusRecentDabord);
  $('derniere').textContent = triees.length
    ? `Dernière prise : ${nomComplet(triees[0])}, ${quand(triees[0])}.`
    : boutons.length ? "Appuie sur un bouton : la date et l'heure sont notées automatiquement."
      : 'Remplis le formulaire une première fois. Ensuite, un seul appui suffira pour noter le même médicament.';

  const derniere = triees[0];
  $('commenter').hidden = !derniere;
  if (derniere) {
    $('commenter').replaceChildren(...(derniere.remarque
      ? [creer('small', {}, derniere.remarque), 'Modifier le commentaire']
      : ['Ajouter un commentaire à cette prise']));
    $('commenter').onclick = () => ouvrir(derniere);
  }

  const fixes = new Set(boutons.map(cleMedicament));
  $('boutons').replaceChildren(...boutons.map((b) => {
    const derniere = triees.find((p) => cleMedicament(p) === cleMedicament(b));
    return creer('button', { onclick: () => noterMaintenant(b) }, b.medicament, ...(b.dose ? [creer('br'), b.dose] : []),
      creer('small', {}, derniere ? `Dernière : ${quand(derniere)}` : 'Pas encore noté'));
  }));

  // Les médicaments des 60 derniers jours, les plus notés en premier.
  const limite = decaler(aujourdhui(), -60);
  const habituels = regrouper(prises.filter((p) => p.date >= limite && !fixes.has(cleMedicament(p)))).sort((a, b) => b.nombre - a.nombre).slice(0, 5);
  $('habituels').replaceChildren(...habituels.map((g) => creer('button', {
    className: 'habituel',
    onclick: () => noterMaintenant(g),
  }, creer('span', {}, nomComplet(g), creer('small', {}, `Dernière : ${quand(g.derniere)}`)),
  creer('span', { className: 'action' }, 'Noter'))));

  $('titre-form').textContent = habituels.length || boutons.length ? 'Autre prise, ou autre heure' : 'Première prise';
  $('noms').replaceChildren(...[...new Set(triees.map((p) => p.medicament))].map((n) => new Option(n, n)));
  proposerMaintenant();
}

function afficherJournal() {
  const jours = Map.groupBy
    ? Map.groupBy([...prises].reverse().sort(plusRecentDabord), (p) => p.date)
    : [...prises].reverse().sort(plusRecentDabord).reduce((m, p) => m.set(p.date, [...(m.get(p.date) || []), p]), new Map());
  $('exporter').disabled = !prises.length;
  if (!jours.size) {
    $('liste').replaceChildren(creer('p', { className: 'discret' }, 'Aucune prise notée. Tu peux en noter une, ou importer un journal existant ci-dessous.'));
    return;
  }
  $('liste').replaceChildren(...[...jours].map(([jour, liste]) => creer('div', { className: 'jour' },
    creer('h2', {}, afficherJour(jour, aujourdhui())),
    creer('ul', {}, ...liste.map((p) => creer('li', {}, creer('button', { className: 'prise', onclick: () => ouvrir(p) },
      creer('span', { className: 'heure' }, afficherHeure(p.heure)),
      creer('span', { className: 'quoi' }, nomComplet(p), creer('small', p.remarque ? {} : { className: 'inviter' }, p.remarque || 'Ajouter un commentaire')))))))));
}

let duree = 30;

function graphique(b) {
  const max = Math.max(...b.barres.map((x) => x.nombre));
  const sortie = creer('output', {}, 'Touche une barre pour voir le détail.');
  const nommer = (x) => {
    if (b.pas === 'jour') return majuscule(afficherJour(x.debut, aujourdhui()));
    const date = (c) => afficherJour(c, aujourdhui(), true);
    return `Du ${date(x.debut)} au ${date(x.fin)}`.replace("Du aujourd'hui au aujourd'hui", "Aujourd'hui").replace("au aujourd'hui", "à aujourd'hui");
  };
  const boutons = b.barres.map((x) => {
    const barre = creer('i');
    barre.style.height = `${(x.nombre / max) * 100}%`;
    const texte = `${nommer(x)} : ${x.nombre ? pluriel(x.nombre, 'prise') : 'aucune prise'}`;
    const bouton = creer('button', { title: texte, ariaLabel: texte, ariaPressed: 'false' }, barre);
    bouton.onclick = () => {
      boutons.forEach((y) => { y.ariaPressed = String(y === bouton); });
      sortie.textContent = texte;
    };
    return bouton;
  });
  return creer('figure', { className: 'graphique' },
    creer('figcaption', {}, `Prises par ${b.pas} (maximum ${max})`),
    creer('div', { className: 'barres' }, ...boutons),
    creer('div', { className: 'axe' }, creer('span', {}, afficherJour(b.debut, aujourdhui(), true)), creer('span', {}, afficherJour(b.fin, aujourdhui(), true))),
    sortie);
}

function texteBilan(b) {
  const date = (c) => c.split('-').reverse().join('/');
  return [`Prises de médicaments du ${date(b.debut)} au ${date(b.fin)}`,
    `${pluriel(b.total, 'prise')} sur ${pluriel(b.joursAvecPrise, 'jour')}`, '',
    ...b.medicaments.map((g) => `${nomComplet(g)} : ${pluriel(g.nombre, 'prise')} sur ${pluriel(g.jours.size, 'jour')}, dernière le ${date(g.derniere.date)} à ${afficherHeure(g.derniere.heure)}`),
  ].join('\n');
}

function afficherBilan() {
  for (const x of $('periodes').children) x.ariaPressed = String((Number(x.dataset.duree) || null) === duree);
  const b = bilan(prises, aujourdhui(), duree);
  if (!b.total) {
    $('bilan').replaceChildren(creer('p', { className: 'discret' }, 'Aucune prise notée sur cette période.'));
    return;
  }
  const resume = creer('p', { className: 'phrase' }, creer('strong', {}, pluriel(b.total, 'prise')),
    b.nbJours > 1 ? `, sur ${b.joursAvecPrise} des ${b.nbJours} derniers jours.` : " aujourd'hui.");
  const partage = creer('button', { className: 'principal' }, 'Partager ce bilan');
  partage.onclick = () => partager({ text: texteBilan(b) }, async () => {
    try {
      await navigator.clipboard.writeText(texteBilan(b));
      informer('Bilan copié.');
    } catch {
      informer('Le partage ne fonctionne pas sur cet appareil.');
    }
  });
  $('bilan').replaceChildren(resume, ...(b.barres.length > 1 ? [graphique(b)] : []),
    creer('h2', {}, 'Par médicament'),
    creer('ul', { className: 'medicaments' }, ...b.medicaments.map((g) => creer('li', {},
      creer('div', {}, nomComplet(g), creer('small', {}, `Sur ${pluriel(g.jours.size, 'jour')}, dernière ${quand(g.derniere)}`)),
      creer('b', {}, pluriel(g.nombre, 'prise'))))),
    partage);
}

$('periodes').addEventListener('click', (e) => {
  const bouton = e.target.closest('button');
  if (!bouton) return;
  duree = Number(bouton.dataset.duree) || null;
  afficherBilan();
});

function afficher() {
  afficherNoter();
  afficherJournal();
  afficherBilan();
}

const onglets = document.querySelectorAll('nav button');
for (const onglet of onglets) {
  onglet.addEventListener('click', () => {
    for (const o of onglets) {
      o.toggleAttribute('aria-current', o === onglet);
      $(`vue-${o.dataset.vue}`).hidden = o !== onglet;
    }
    window.scrollTo(0, 0);
  });
}
onglets[0].setAttribute('aria-current', 'page');

// L'appli peut rester ouverte des jours : au retour, on remet « aujourd'hui » à jour.
document.addEventListener('visibilitychange', () => { if (!document.hidden) afficher(); });
window.addEventListener('storage', (e) => { if (e.key === CLE) { prises = charger(); afficher(); } });
setInterval(proposerMaintenant, 15000);
window.addEventListener('storage', (e) => { if (e.key === CLE_BOUTONS) { boutons = chargerBoutons(); afficher(); } });

afficher();
if (localStorage.getItem(`${CLE}.illisible`) && !prises.length) informer("Le journal enregistré est illisible. Une copie a été gardée ; importe ta dernière sauvegarde.");
lireLien();
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js');
