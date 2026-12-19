# Pourquoi Fluixi

**Construisez avec une réactivité fine, ou apportez vos composants React et Vue existants.**

Fluixi est un framework TypeScript full-stack. Vos pages se mettent à jour par des signaux, sans
DOM virtuel ni réaffichage, et la même application contient ses routes, son code serveur, son
authentification et son déploiement. Les composants React et Vue que vous avez déjà, et les
bibliothèques dont ils viennent, s'affichent dedans, sur le serveur comme dans le navigateur.

```tsx
// src/routes/index.tsx
import { Button } from '~/react/ui/button'; // un composant shadcn/ui, écrit pour React

export default function Home() {
  const count = $signal(0);

  return (
    <main>
      <p>Cliqué {count()} fois</p>
      <Button onClick={() => count.set(count() + 1)}>Ajouter un</Button>
    </main>
  );
}
```

La page est en Fluixi. Le bouton est en React. Un clic change un seul nœud de texte.

## Rapide par construction

Les composants s'exécutent une fois. Un signal sait quelles parties de la page le lisent, et un
changement met ces parties à jour directement : pas d'arbre à comparer, pas de composant à
réexécuter.

- [Signaux](/v1/fr/signals), [valeurs dérivées](/v1/fr/derived-values) et
  [stores](/v1/fr/stores) sur le modèle TC39 Signals.
- Rendu serveur en [streaming](/v1/fr/streaming) et hydratation.
- [Stratégies de chargement](/v1/fr/load-strategies) : le code d'un composant arrive quand il
  devient visible, quand le navigateur est inactif, à la première interaction, ou seulement dans
  le navigateur.

## Tout ce qu'une application demande

Un projet et un `fluixi.config.ts`, de la première page à la production.

- [Routage par fichiers](/v1/fr/routing) avec données de route et [cache](/v1/fr/caching).
- [Fonctions serveur](/v1/fr/server-functions), [routes d'API](/v1/fr/api-routes),
  [contrats d'API](/v1/fr/api-contracts) typés et [OpenAPI](/v1/fr/openapi).
- [Authentification](/v1/fr/authentication) : sessions, OAuth2 et OpenID Connect, vérification
  de jetons.
- [Styles](/v1/fr/styling) en CSS scopé, [thèmes](/v1/fr/theming), [i18n](/v1/fr/i18n),
  [images](/v1/fr/images), [SEO](/v1/fr/seo).
- [Génération statique](/v1/fr/static-generation) et [déploiement](/v1/fr/deployment).
- Les composants Fluixi UI aux skins interchangeables, et `@fluixi/forms`.

## Adopter sans tout réécrire

La plupart des équipes ont déjà des composants auxquels elles tiennent. Fluixi les utilise tels
quels.

- Les [composants React et Vue](/v1/fr/react-and-vue) s'utilisent comme balises dans les pages
  Fluixi, s'affichent sur le serveur et s'hydratent. Les signaux se partagent dans les deux sens.
- Les bibliothèques d'interface suivent : shadcn/ui (`fluixi add shadcn`), MUI, Vuetify, et toute
  autre bibliothèque qui respecte les mêmes règles.
- Les composants Fluixi vont aussi dans l'autre sens : dans une application React ou Vue, ou
  partout sous forme de [web components](/v1/fr/web-components).

Une équipe peut donc commencer une nouvelle partie en Fluixi, garder le reste, et le migrer quand
cela en vaut la peine.

## Fait pour être vérifié

Le compilateur de Fluixi sait quelles valeurs sont réactives : il peut donc vous signaler du code
qui ne se mettra pas à jour, dans le terminal avec `fluixi check`, dans l'éditeur avec
`@fluixi/ts-plugin`, et à l'exécution dans les devtools.
[Comment fonctionne Fluixi](/v1/fr/how-it-works) explique le modèle qui le permet.

## Statut

Fluixi est en alpha. Les API décrites ici sont celles que nous comptons garder, et chaque version
figure dans le [journal des modifications](/v1/fr/changelog), mais une alpha peut encore renommer
ou retirer une API sans période de dépréciation. La page [Statut](/v1/fr/status) dit ce qui est acquis et ce qui ne l'est pas.

## Avec un assistant de code

Les assistants ont vu bien plus de React que de Fluixi, et les habitudes React compilent en Fluixi
mais ne se mettent pas à jour. Donnez au vôtre les règles et le guide avant qu'il écrive du code :

- [`/llms.txt`](https://docs.fluixi.com/llms.txt) : les règles, puis chaque page avec un résumé d'une ligne ;
- [`/llms-full.txt`](https://docs.fluixi.com/llms-full.txt) : les règles et tout le guide en un fichier ;
- n'importe quelle page en Markdown : ajoutez `.md` à son adresse.

Suite : **[Démarrage rapide](/v1/fr/quickstart)**, une application qui tourne en quelques minutes.
