# React et Vue

`@fluixi/react` et `@fluixi/vue` placent des composants React ou Vue dans une application
Fluixi, et des composants Fluixi dans une application React ou Vue. Les deux sens se rendent sur
le serveur et s'hydratent.

| | Dans une application Fluixi | Dans une application React ou Vue |
| --- | --- | --- |
| React | `fromReact(Card)` | `toReact(Counter)` |
| Vue | `fromVue(Panel)` | `toVue(Counter)` |
| Lire un signal Fluixi | | `useSignal(signal)` |

## Mise en place dans une application Fluixi

```sh
pnpm add @fluixi/react react react-dom
pnpm add -D @vitejs/plugin-react @types/react @types/react-dom
```

```ts
// fluixi.config.ts
export default defineConfig({
  frameworks: { react: 'src/react/**', vue: true },
});
```

Start charge les plugins Vite de React et de Vue, celui de React pour les fichiers indiqués. Le
compilateur de Fluixi laisse ces fichiers et les fichiers `.vue` de côté, et React ou Vue n'est
résolu qu'une fois pour toute l'application. `create-fluixi --react --vue` écrit tout cela, avec
un exemple de chaque.

Les fichiers React ont la même extension `.tsx` que ceux de Fluixi : chacun commence donc par une
directive pour le vérificateur de types :

```tsx
/** @jsxImportSource react */
import { useState } from 'react';

export function Card(props: { title: string; onLike?: (n: number) => void }) {
  const [n, setN] = useState(0);
  return (
    <button onClick={() => { setN(n + 1); props.onLike?.(n + 1); }}>
      {props.title}: {n}
    </button>
  );
}
```

Pour un autre plugin, `@vitejs/plugin-react-swc` ou la configuration du React Compiler,
passez-le dans `plugin` avec les mêmes fichiers en `include` :

```ts
frameworks: { react: { files: 'src/react/**', plugin: reactSwc({ include: ['src/react/**'] }) } },
```

Les composants d'un paquet sont aussi ceux du framework quand vous listez le paquet :

```ts
frameworks: {
  react: { files: 'src/react/**', packages: ['@acme/react-ui'] },
  vue: { packages: ['@acme/vue-ui'] },
},
```

Avec seulement `packages`, le plugin de React n'est pas chargé : les paquets sont déjà construits.

## Des composants React ou Vue dans les pages Fluixi

Enveloppez chaque composant une fois, au niveau du module :

```ts
// src/lib/guests.ts
import { fromReact } from '@fluixi/react';
import { fromVue } from '@fluixi/vue';
import { Card } from '../react/card.js';
import Panel from '../vue/Panel.vue';

export const FxCard = fromReact(Card);
export const FxPanel = fromVue(Panel);
```

```tsx
export default function Home() {
  const likes = $signal(0);
  return (
    <section>
      <p>J'aime : {likes()}</p>
      <FxCard load:visible title="J'aime" onLike={(n) => likes.set(n)} />
      <FxPanel label="Réglages" />
    </section>
  );
}
```

- Les props mettent le composant à jour sur place. Une prop fonction reste la même fonction et
  appelle la dernière passée. Pour Vue, `onSave` écoute `emit('save')`.
- Les enfants Fluixi arrivent comme enfants React ou comme slot par défaut de Vue.
- Une erreur que le composant ne traite pas atteint l'`ErrorBoundary` le plus proche.
- Le composant se place dans un `<fluixi-boundary>` en `display: contents`.
- L'enveloppe prend les props du composant : `fromReact` les lit dans le type React, `fromVue`
  dans le type Vue, émissions comprises en props `on`.

`tsc` seul lit un fichier `.vue` à travers un shim qui ne déclare aucune prop : `FxPanel`
accepte alors n'importe quelles props. Vérifiez l'app avec `vue-tsc`, qui lit les vraies, ou
donnez au composant son type là où vous l'importez :

```ts
import type { DefineComponent } from 'vue';
import PanelComponent from '../vue/Panel.vue';
import type { PanelProps } from '../vue/panel.js';

export const FxPanel = fromVue(PanelComponent as DefineComponent<PanelProps>);
```

Le serveur envoie le balisage du composant, et le navigateur le reprend avec la page. Avec
`load:` sur la balise, comme `FxCard` ci-dessus, son code est chargé quand la stratégie se
déclenche, puis il hydrate ce balisage. D'ici là, le balisage est lisible et le composant n'a pas
tourné dans le navigateur.

### Sans enveloppe

Un composant importé d'un fichier `.vue`, d'un des fichiers de `frameworks.react` ou d'un paquet
listé s'utilise comme balise dans un fichier Fluixi. Le compilateur l'enveloppe dans `fromVue` ou
`fromReact` :

```tsx
import Panel from '../vue/Panel.vue';

export default function Settings() {
  return (
    <section>
      <Panel label="Réglages" onSave={(value) => save(value)} />
      <Panel load:visible label="Historique" />
    </section>
  );
}
```

- Sans `load:`, le composant s'hydrate avec la page. Avec `load:`, son code est chargé quand la
  stratégie se déclenche (`visible`, `idle`, `interaction`, `media`, `never`), puis il hydrate le
  balisage envoyé par le serveur.
- Seules les balises sont enveloppées. `Panel` utilisé comme valeur reste le composant Vue.
  Passé à `Dynamic` ou par une prop, il s'affiche quand même, à travers `@fluixi/vue`.
- Les props sont typées d'après le composant, sous `vue-tsc`, comme avec `fromVue`.
- Un composant React est enveloppé quand son import nomme un des fichiers de `frameworks.react`
  (par un chemin relatif, depuis la racine ou à travers un paquet du workspace) ou un paquet
  listé. Un import à travers un alias (`resolve.alias`, `paths` du tsconfig) n'est pas reconnu :
  utilisez un chemin relatif ou le nom du paquet.
- Un composant React importé d'ailleurs échoue dans le navigateur avec une erreur qui nomme la
  correction. `@fluixi/ts-plugin` le signale dans l'éditeur et propose de l'envelopper avec
  `fromReact`.

## Des composants Fluixi dans une application React ou Vue

```tsx
import { toReact, useSignal } from '@fluixi/react';
import { Counter } from './fluixi/counter.js';
import { likes } from './fluixi/likes.js';

const FxCounter = toReact(Counter);

export function App() {
  const likeCount = useSignal(likes);
  return <FxCounter label={`J'aime : ${likeCount}`} />;
}
```

Les props arrivent au composant Fluixi comme des getters, chacun mis à jour séparément. Aucun
élément n'est ajouté : ses nœuds se placent parmi leurs voisins React ou Vue, si bien que les
listes, flex et grid les voient tels qu'écrits. Passez `{ container: 'boundary' }` pour les
envelopper. Les enfants que vous passez (enfants React, slot par défaut de Vue) se rendent dans
un `<fluixi-boundary data-fx-slot>` que le composant place là où il lit `props.children`. Gardez
un signal partagé avec React ou Vue dans son propre module, pour que le
rechargement à chaud mette à jour les modules autour.

Les deux compilateurs doivent se partager les fichiers :

```ts
// vite.config.ts dans une application React
plugins: [fluixi({ include: ['src/fluixi/**'] }), react({ exclude: ['src/fluixi/**'] })];
```

Les fichiers Fluixi y commencent par `/** @jsxImportSource @fluixi/jsx */`. Une application Vue
n'a besoin que de `fluixi()` à côté de `vue()`.

Quand React ou Vue rend sur le serveur, appelez `installServerRenderer()` de
`@fluixi/dom/server` une fois dans son point d'entrée serveur. L'option `hydrate` de
l'enveloppe dit quand le navigateur reprend le balisage :

| `hydrate` | Quand |
| --- | --- |
| `'load'` (par défaut) | dès que la page s'exécute |
| `'idle'` | le navigateur est inactif |
| `'visible'` | le composant entre dans la vue |

Vue reçoit son balisage entre un `<template>` vide et un commentaire, sans élément autour.
React n'envoie de balisage que dans un élément : le composant s'y trouve donc dans un
`<fluixi-boundary>`, qu'il garde après l'hydratation. Sans cet appel, le serveur avertit une fois
et le composant se rend dans le navigateur.

## Styles d'un framework à l'autre

Un `<fluixi-boundary>` est en `display: contents` : il ne crée pas de boîte et la mise en page ne
change pas. Il apparaît :

- autour d'un composant React ou Vue dans une page Fluixi ;
- autour d'un composant Fluixi que React a rendu sur le serveur, ou qui reçoit
  `{ container: 'boundary' }` ;
- autour des enfants passés à un composant Fluixi depuis React ou Vue (`data-fx-slot`).

Les sélecteurs qui comptent les éléments le voient quand même : `>`, `+`, `~`, `:first-child` et
`:nth-child`. Ils voient aussi le `<template>` vide qui marque le début d'un composant Fluixi
parmi des voisins React ou Vue. Les feuilles de style de Fluixi UI sont réécrites au build pour
regarder à travers les deux.
Votre propre CSS ne l'est pas : là où une règle doit traverser, utilisez un sélecteur descendant
(`.list li` plutôt que `.list > li`).

## Limites

- Un composant React ou Vue qui reçoit des enfants Fluixi se rend dans le navigateur seulement,
  pour l'instant. Les enfants React et le slot par défaut Vue d'un composant Fluixi se rendent
  sur le serveur, dans son balisage ; à l'hydratation, React ou Vue les rend à nouveau sur place.
- Avec le `renderToString` synchrone, un composant React ou Vue se rend dans le navigateur :
  `renderToStringAsync`, qu'utilise `@fluixi/start`, l'attend.
- Les props doivent donner le même balisage sur le serveur et dans le navigateur : pas de valeur
  aléatoire ni de date.
