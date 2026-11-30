# CORTEX CLUB — le terrain de jeu du B1

Un quiz de révision pour les capsules de B1 informatique, cybersécurité et IA-data. Style, logo et illustrations sont intégrés au HTML : aucune bibliothèque externe n’est nécessaire.

## Jouer avec des amis sur Internet

[![Déployer le quiz sur Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fsamiabi08%2Fqcm-outils-ia)

GitHub garde le code, mais GitHub Pages ne peut pas faire tourner le serveur qui crée les salles. Pour obtenir une adresse de jeu publique :

1. Clique sur **Déployer le quiz sur Render** et connecte Render au dépôt GitHub si le site le demande.
2. Vérifie le service proposé puis lance le déploiement.
3. Quand le service est prêt, ouvre son adresse publique en `onrender.com`.
4. L’animateur crée une salle et partage le code. Les joueurs ouvrent **la même adresse `onrender.com`**, saisissent le code et leur pseudo.

Le fichier `render.yaml` configure le serveur Node et le port fourni par l’hébergeur. Les salles sont gardées en mémoire : elles se ferment si le serveur redémarre. Sur le forfait gratuit de Render, le site peut s’endormir après une période sans visite et le premier chargement suivant peut prendre un moment.

## Lancer sur son ordinateur

Installe Node.js, puis double-clique sur `Lancer le quiz.bat`. Garde la fenêtre noire ouverte pendant la partie. L’animateur et les joueurs doivent être sur le même Wi‑Fi ; ils utilisent l’adresse affichée par le serveur.

Tu peux aussi ouvrir un terminal dans ce dossier et lancer :

```powershell
node server.js
```

Puis ouvre `http://localhost:3000` sur l’ordinateur qui anime la partie.
