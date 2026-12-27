import test from 'node:test';
import assert from 'node:assert/strict';
import { afficherHeure, arrondir, bilan, depuisCsv, nouvelles, versCsv } from '../journal.js';

const prise = (date, heure = '08:00', medicament = 'Médicament A', dose = '1 comprimé', remarque = '') => ({ date, heure, medicament, dose, remarque });

test("arrondit à l'heure la plus proche, y compris autour de minuit", () => {
  assert.deepEqual(arrondir(new Date(2025, 0, 5, 11, 7)), { date: '2025-01-05', heure: '11:00' });
  assert.deepEqual(arrondir(new Date(2025, 0, 5, 11, 30)), { date: '2025-01-05', heure: '12:00' });
  assert.deepEqual(arrondir(new Date(2025, 11, 31, 23, 40)), { date: '2026-01-01', heure: '00:00' });
  assert.equal(afficherHeure('08:00'), '8\u00a0h');
  assert.equal(afficherHeure('08:05'), '8\u00a0h\u00a005');
});

test('un journal exporté puis relu est identique', () => {
  const prises = [prise('2025-01-05', '08:00', 'A, "fort"', '', 'ligne 1\nligne 2'), prise('2025-01-06')];
  assert.deepEqual(depuisCsv(`\uFEFF${versCsv(prises)}`), { prises, ignorees: 0 });
});

test('lit aussi les points-virgules et compte les lignes illisibles', () => {
  const lu = depuisCsv('Date;Heure;Medicament;Dose\r\n2025-01-05;8:00;A;1\r\n2025-02-31;08:00;A;1\r\n');
  assert.deepEqual(lu, { prises: [prise('2025-01-05', '08:00', 'A', '1')], ignorees: 1 });
  assert.throws(() => depuisCsv('nom,ville\nx,y'));
});

test('réimporter ne crée pas de doublon mais garde deux prises identiques', () => {
  const p = prise('2025-01-05');
  assert.equal(nouvelles([p], [{ ...p, medicament: 'medicament a', dose: '1comprimé' }]).length, 0);
  assert.equal(nouvelles([p], [p, p]).length, 1);
});

test('bilan : bornes, regroupement et barres', () => {
  const prises = [prise('2025-03-31'), prise('2025-03-31', '20:00', 'medicament a'), prise('2025-03-25'), prise('2025-03-24')];
  const b = bilan(prises, '2025-03-31', 7);
  assert.equal(b.total, 3);
  assert.equal(b.joursAvecPrise, 2);
  assert.equal(b.medicaments.length, 1);
  assert.equal(b.barres.length, 7);
  for (const duree of [30, 90, null]) {
    const x = bilan([...prises, prise('2024-01-01')], '2025-03-31', duree);
    assert.equal(x.barres.reduce((s, y) => s + y.nombre, 0), x.total);
  }
  assert.equal(bilan([prise('2024-01-01')], '2025-03-31', null).pas, 'mois');
});
