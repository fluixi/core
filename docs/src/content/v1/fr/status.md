# Statut

Fluixi est en alpha. Chaque paquet sort en `1.0.0-alpha.N`, et le
[journal des modifications](/v1/fr/changelog) liste ce que chaque version a changé.

## Ce que signifie alpha

- Tous les paquets `@fluixi/*` sortent ensemble, sous un seul numéro de version. Gardez-les à la
  même version ; une application créée par `npm create fluixi` part ainsi.
- Une version peut renommer ou retirer une API sans période de dépréciation. Le journal des
  modifications indique alors ce qui la remplace.
- Les versions sont fréquentes. Les tags npm `alpha` et `latest` pointent tous deux vers la plus
  récente.

## Ce qui est acquis

Le modèle décrit dans ces pages est celui que Fluixi garde : des signaux qu'on lit en les appelant
et qu'on écrit avec `.set()`, des composants qui s'exécutent une fois, le contrôle de flux avec `Show`, `For` et `Switch`, les données de route par
`routeData`, les fonctions serveur, le routage par fichiers et un seul `fluixi.config.ts`. Les noms
et les options autour peuvent encore changer avant la 1.0.

## Limites connues

- `<Show>` n'a pas de forme `keyed` : un nouvel objet dans `when` ne remonte pas la branche.
- Rien ne permet de laisser une partie statique d'une page sans hydratation ; `<ClientOnly>` et
  [`load:client`](/v1/fr/load-strategies#loadclient) couvrent le cas inverse.
- Le [streaming](/v1/fr/streaming) est désactivé tant que `stream: true` n'est pas dans `fluixi.config.ts` ; sans lui,
  une page part une fois ses données chargées.
- Les composants React et Vue ont [leurs propres limites](/v1/fr/react-and-vue#limites),
  surtout pour du balisage Fluixi passé en enfants.
- L'enveloppe automatique des balises React et Vue et `load:client` demandent le plugin Vite du
  compilateur. [Le plugin Babel](/v1/fr/compiler#utiliser-babel-malgré-tout) vous les laisse.

## Signaler un problème

Les bugs et les questions vont dans les [issues GitHub](https://github.com/fluixi/core/issues).
Un problème de sécurité suit la procédure de
[SECURITY.md](https://github.com/fluixi/core/blob/main/SECURITY.md), pas une issue publique.
