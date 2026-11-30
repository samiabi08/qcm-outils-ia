# Quiz B1 — révisions et parties en direct

Quiz interactif de révision de première année, en HTML, CSS et JavaScript natifs. Aucun paquet ni bibliothèque externe n’est nécessaire.

## Lancer le quiz sur Windows

Installe Node.js, puis double-clique sur `Lancer le quiz.bat`. Le script démarre le serveur et ouvre le quiz dans le navigateur.

Tu peux aussi ouvrir un terminal dans ce dossier et lancer :

```powershell
node server.js
```

Ouvre ensuite `http://localhost:3000` sur l’ordinateur qui anime la partie. Garde la fenêtre du serveur ouverte pendant le jeu.

## Jouer à plusieurs sur le même Wi‑Fi

1. L’animateur clique sur **Créer une partie**.
2. Il partage le code ou l’adresse affichée.
3. Les autres ouvrent cette adresse sur un téléphone ou un ordinateur connecté au même Wi‑Fi, saisissent le code et leur pseudo.
4. L’animateur lance la partie.

Le serveur gère les salles, réponses, chronomètre, points et classement. Il faut le laisser ouvert pendant toute la partie. Si Windows affiche une demande d’accès au réseau, autorise Node.js sur le réseau privé utilisé.

## Hébergement Internet

Le dépôt GitHub contient les sources, mais GitHub Pages ne peut pas exécuter `server.js`. Pour jouer depuis des réseaux différents, il faut héberger ce serveur Node.js sur un service compatible et partager son adresse publique. Les salles sont gardées en mémoire : elles disparaissent quand le serveur redémarre.
