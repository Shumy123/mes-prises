// Logique du journal, sans affichage : dates, CSV, regroupements.

export const ENTETE = ['date', 'heure (Paris)', 'médicament', 'dose', 'remarque'];

const deux = (n) => String(n).padStart(2, '0');

export const cleJour = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;

export function depuisCle(cle) {
  const [a, m, j] = cle.split('-').map(Number);
  return new Date(a, m - 1, j);
}

export function decaler(cle, jours) {
  const d = depuisCle(cle);
  d.setDate(d.getDate() + jours);
  return cleJour(d);
}

export const moment = (d) => ({ date: cleJour(d), heure: `${deux(d.getHours())}:${deux(d.getMinutes())}` });

export function afficherHeure(heure) {
  const [h, m] = heure.split(':');
  return m === '00' ? `${Number(h)}\u00a0h` : `${Number(h)}\u00a0h\u00a0${m}`;
}

export function afficherJour(cle, aujourdhui, court = false) {
  if (cle === aujourdhui) return "aujourd'hui";
  if (cle === decaler(aujourdhui, -1)) return 'hier';
  const options = court
    ? { day: 'numeric', month: 'short' }
    : { weekday: 'long', day: 'numeric', month: 'long' };
  if (cle.slice(0, 4) !== aujourdhui.slice(0, 4)) options.year = 'numeric';
  return depuisCle(cle).toLocaleDateString('fr-FR', options);
}

const simplifier = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Même médicament et même dose, sans tenir compte des accents ni des majuscules. */
export const cleMedicament = (p) => `${simplifier(p.medicament)}|${simplifier(p.dose).replace(/ /g, '')}`;

export const nomComplet = (p) => [p.medicament, p.dose].filter(Boolean).join(' ');

const instant = (p) => `${p.date} ${p.heure}`;
const minutes = (p) => Date.parse(`${p.date}T${p.heure}Z`) / 60000;

/** Prise du même médicament notée à moins d'une heure d'écart, s'il y en a une. */
export const prochePrise = (prises, p) => prises
  .filter((q) => cleMedicament(q) === cleMedicament(p) && Math.abs(minutes(q) - minutes(p)) < 60)
  .sort(plusRecentDabord)[0];

export const plusRecentDabord = (a, b) => instant(b).localeCompare(instant(a));

export function regrouper(prises) {
  const groupes = new Map();
  for (const p of [...prises].sort(plusRecentDabord)) {
    const cle = cleMedicament(p);
    if (!groupes.has(cle)) {
      groupes.set(cle, { cle, medicament: p.medicament, dose: p.dose, derniere: p, nombre: 0, jours: new Set() });
    }
    const g = groupes.get(cle);
    g.nombre += 1;
    g.jours.add(p.date);
  }
  return [...groupes.values()];
}

/** Bilan sur les `duree` derniers jours, ou depuis la première prise si `duree` vaut null. */
export function bilan(prises, aujourdhui, duree) {
  const premiere = prises.reduce((min, p) => (p.date < min ? p.date : min), aujourdhui);
  const debut = duree ? decaler(aujourdhui, 1 - duree) : premiere;
  const fin = aujourdhui;
  const retenues = prises.filter((p) => p.date >= debut && p.date <= fin);
  const nbJours = Math.round((depuisCle(fin) - depuisCle(debut)) / 864e5) + 1;
  const pas = nbJours <= 32 ? 'jour' : nbJours <= 100 ? 'semaine' : 'mois';

  const parJour = new Map();
  for (const p of retenues) parJour.set(p.date, (parJour.get(p.date) || 0) + 1);

  const barres = [];
  let courante = null;
  for (let jour = debut, i = 0; jour <= fin; jour = decaler(jour, 1), i += 1) {
    const nouvelle = pas === 'jour' || (pas === 'semaine' ? i % 7 === 0 : !courante || jour.slice(0, 7) !== courante.debut.slice(0, 7));
    if (nouvelle) barres.push(courante = { debut: jour, fin: jour, nombre: 0 });
    courante.fin = jour;
    courante.nombre += parJour.get(jour) || 0;
  }

  return {
    debut, fin, nbJours, pas, barres,
    total: retenues.length,
    joursAvecPrise: parJour.size,
    medicaments: regrouper(retenues).sort((a, b) => b.nombre - a.nombre),
  };
}

const champCsv = (t) => (/[",;\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);

export function versCsv(prises) {
  const lignes = [...prises].sort((a, b) => plusRecentDabord(b, a))
    .map((p) => [p.date, p.heure, p.medicament, p.dose, p.remarque]);
  return [ENTETE, ...lignes].map((l) => l.map(champCsv).join(',')).join('\n') + '\n';
}

function decouper(texte, separateur) {
  const lignes = [];
  let ligne = [], champ = '', cite = false;
  for (let i = 0; i < texte.length; i += 1) {
    const c = texte[i];
    if (cite) {
      if (c !== '"') champ += c;
      else if (texte[i + 1] === '"') { champ += '"'; i += 1; } else cite = false;
    } else if (c === '"' && champ === '') cite = true;
    else if (c === separateur) { ligne.push(champ); champ = ''; }
    else if (c === '\n') { ligne.push(champ); lignes.push(ligne); ligne = []; champ = ''; }
    else if (c !== '\r') champ += c;
  }
  if (champ || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes.filter((l) => l.some((v) => v.trim()));
}

/** Lit un CSV ; lève une erreur si les colonnes attendues manquent. */
export function depuisCsv(texte) {
  const propre = texte.replace(/^\uFEFF/, '');
  const separateur = propre.split('\n', 1)[0].includes(';') ? ';' : ',';
  const [entete = [], ...lignes] = decouper(propre, separateur);
  const colonne = (debut) => entete.findIndex((t) => simplifier(t).startsWith(debut));
  const col = { date: colonne('date'), heure: colonne('heure'), medicament: colonne('medicament'), dose: colonne('dose'), remarque: colonne('remarque') };
  if (col.date < 0 || col.heure < 0 || col.medicament < 0) {
    throw new Error("Ce fichier n'est pas un journal de prises.");
  }
  const prises = [];
  let ignorees = 0;
  for (const l of lignes) {
    const lire = (c) => (col[c] < 0 ? '' : (l[col[c]] || '').trim());
    const heure = /^(\d{1,2}):(\d{2})/.exec(lire('heure'));
    const p = {
      date: lire('date'),
      heure: heure ? `${heure[1].padStart(2, '0')}:${heure[2]}` : '',
      medicament: lire('medicament'), dose: lire('dose'), remarque: lire('remarque'),
    };
    if (estValide(p)) prises.push(p);
    else ignorees += 1;
  }
  return { prises, ignorees };
}

export function estValide(p) {
  return /^\d{4}-\d{2}-\d{2}$/.test(p.date) && cleJour(depuisCle(p.date)) === p.date
    && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.heure) && Boolean(p.medicament);
}

/**
 * Lit le contenu d'un lien de transfert (JSON en base64url, placé après le # de l'adresse).
 * Cette partie de l'adresse n'est jamais envoyée au serveur.
 */
export function depuisLien(code) {
  const octets = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const { prises = [], boutons = [] } = JSON.parse(new TextDecoder().decode(octets));
  const texte = (v) => (typeof v === 'string' ? v.trim() : '');
  return {
    prises: prises.map((p) => ({
      date: texte(p.date), heure: texte(p.heure), medicament: texte(p.medicament), dose: texte(p.dose), remarque: texte(p.remarque),
    })).filter(estValide),
    boutons: boutons.map((b) => ({ medicament: texte(b.medicament), dose: texte(b.dose) })).filter((b) => b.medicament),
  };
}

/** Prises du fichier absentes du journal ; réimporter le même fichier n'ajoute rien. */
export function nouvelles(existantes, importees) {
  const signature = (p) => `${instant(p)}|${cleMedicament(p)}`;
  const restantes = new Map();
  for (const p of existantes) restantes.set(signature(p), (restantes.get(signature(p)) || 0) + 1);
  return importees.filter((p) => {
    const n = restantes.get(signature(p)) || 0;
    if (n) restantes.set(signature(p), n - 1);
    return !n;
  });
}
