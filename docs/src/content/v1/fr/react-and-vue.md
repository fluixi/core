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

## Des composants React ou Vue dans les pages Fluixi

Enveloppez chaque composant une fois, au niveau du module :

```ts
// src/lib/guests.ts
import { fromReact } from '@fluixi/react';
import { fromVue } from '@fluixi/vue';
import { Card } from '../react/card.js';
import Panel from '../vue/Panel.vue';

export const FxCard = fromReact(Card, { hydrate: 'visible' });
export const FxPanel = fromVue(Panel);
```

```tsx
export default function Home() {
  const likes = $signal(0);
  return (
    <section>
      <p>J'aime : {likes()}</p>
      <FxCard title="J'aime" onLike={(n) => likes.set(n)} />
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

Le serveur envoie le balisage du composant. `hydrate` dit quand le navigateur le reprend :

| `hydrate` | Quand |
| --- | --- |
| `'idle'` (par défaut) | le navigateur est inactif |
| `'load'` | dès que la page s'exécute |
| `'visible'` | le composant entre dans la vue |

D'ici là, le balisage est lisible et le composant n'a pas tourné dans le navigateur.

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
envelopper. Gardez un signal partagé avec React ou Vue dans son propre module, pour que le
rechargement à chaud mette à jour les modules autour.

Les deux compilateurs doivent se partager les fichiers :

```ts
// vite.config.ts dans une application React
plugins: [fluixi({ include: ['src/fluixi/**'] }), react({ exclude: ['src/fluixi/**'] })];
```

Les fichiers Fluixi y commencent par `/** @jsxImportSource @fluixi/jsx */`. Une application Vue
n'a besoin que de `fluixi()` à côté de `vue()`.

Quand React ou Vue rend sur le serveur, appelez `installServerRenderer()` de
`@fluixi/dom/server` une fois dans son point d'entrée serveur. Le composant se rend alors dans un
`<fluixi-boundary>` et s'hydrate avec la même option `hydrate`. Sans cet appel, le serveur
avertit une fois et le composant se rend dans le navigateur.

## Limites

- Un composant qui reçoit des enfants ou un slot se rend dans le navigateur seulement, pour
  l'instant.
- Avec le `renderToString` synchrone, un composant React ou Vue se rend dans le navigateur :
  `renderToStringAsync`, qu'utilise `@fluixi/start`, l'attend.
- Les props doivent donner le même balisage sur le serveur et dans le navigateur : pas de valeur
  aléatoire ni de date.
