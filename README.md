# Mes prises

Une appli web pour noter ses prises de médicaments et en faire le bilan. Elle s'installe sur iPhone et Android et fonctionne sans réseau.

## Installer sur le téléphone

- **iPhone** : ouvrir l'adresse dans Safari, puis Partager, puis « Sur l'écran d'accueil ».
- **Android** : ouvrir l'adresse dans Chrome, puis le menu ⋮, puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».

Sur iPhone, l'appli installée et Safari ont chacun leur journal : installer d'abord, puis importer.

## Où sont les données

Les prises restent dans le stockage du téléphone. L'appli ne les envoie nulle part et ce dépôt n'en contient aucune. Effacer l'appli ou les données du navigateur efface le journal : l'exporter régulièrement (onglet Journal).

Le fichier exporté et importé est un CSV avec les colonnes `date, heure (Paris), médicament, dose, remarque`. Réimporter le même fichier n'ajoute pas de doublon.

## Développer

Aucune dépendance ni étape de construction.

```sh
python3 -m http.server 8000   # puis http://localhost:8000
node --test                   # tests de la logique
```
