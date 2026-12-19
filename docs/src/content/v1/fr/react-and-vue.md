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
# React
pnpm add @fluixi/react react react-dom
pnpm add -D @vitejs/plugin-react @types/react @types/react-dom
# Vue
pnpm add @fluixi/vue vue
pnpm add -D @vitejs/plugin-vue
```

```ts
// fluixi.config.ts
export default defineConfig({
  frameworks: { react: true, vue: true },
});
```

Start charge les plugins Vite de React et de Vue. Les fichiers React sont ceux de `src/react/` ;
donnez un glob (`react: 'app/react/**'`) ou une liste pour les placer ailleurs. Le compilateur de
Fluixi laisse ces fichiers et les fichiers `.vue` de côté, et React ou Vue n'est résolu qu'une fois
pour toute l'application. `create-fluixi --react --vue` écrit tout cela, avec un exemple de chaque.

### La ligne JSX des fichiers React

Les fichiers React ont la même extension `.tsx` que ceux de Fluixi. Vite les compile en React,
mais TypeScript ne lit qu'un réglage JSX par projet, celui de Fluixi ici : chaque fichier React
commence donc par une ligne pour le vérificateur de types :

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

Vous ne l'écrivez pas. `fluixi dev` l'ajoute à chaque fichier React qui ne fixe pas sa source JSX,
au démarrage puis à chaque fichier ajouté ou modifié : les composants issus de `shadcn add`, d'un
générateur ou d'un copier-coller sont typés en React tout de suite. Un fichier qui fixe la sienne
(`@jsxImportSource @emotion/react`, `@jsx`) reste tel quel. Pour les fichiers écrits pendant que le
serveur de dev ne tournait pas :

- l'éditeur signale le fichier (`@fluixi/ts-plugin`, FX9202) et propose une correction rapide qui
  ajoute la ligne ;
- `fluixi check` le signale, et `fluixi check --fix` ajoute la ligne.

Le build n'écrit jamais dans vos fichiers. Coupez la partie du serveur de dev avec
`frameworks: { react: { jsxHeader: false } }`. Avec le compilateur natif de TypeScript 7,
l'éditeur ne charge aucun plugin : là, ce sont `fluixi dev` et `fluixi check --fix` qui ajoutent
la ligne.

### Un autre plugin

Pour un autre plugin, `@vitejs/plugin-react-swc` ou la configuration du React Compiler,
passez-le dans `plugin` avec les mêmes fichiers en `include` :

```ts
frameworks: { react: { files: 'src/react/**', plugin: reactSwc({ include: ['src/react/**'] }) } },
```

### Paquets

Les composants d'un paquet sont aussi ceux du framework quand vous listez le paquet :

```ts
frameworks: {
  react: { files: 'src/react/**', packages: ['@acme/react-ui'] },
  vue: { packages: ['@acme/vue-ui'] },
},
```

Avec seulement `packages` et sans dossier `src/react/`, le plugin de React n'est pas chargé : les
paquets sont déjà construits. Les paquets listés sont inclus dans le build serveur : une
bibliothèque qui importe son propre CSS, comme Vuetify, n'a pas besoin d'entrée `ssrNoExternal`.

### Configuration de l'application

Une bibliothèque d'interface veut souvent un provider autour des composants (un thème, un client
de requêtes) ou un plugin sur l'application Vue. Placez-le dans un module de configuration, que
start charge avant que le moindre composant React ou Vue ne se rende, sur le serveur et dans le
navigateur :

```tsx
// src/react.setup.tsx : placé autour de chaque racine React
import { ThemeProvider } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { theme } from './react/theme';

export default function Setup(props: { children?: ReactNode }) {
  return <ThemeProvider theme={theme}>{props.children}</ThemeProvider>;
}
```

```ts
// src/vue.setup.ts : exécuté pour chaque application Vue
import type { App } from 'vue';
import { createVuetify } from 'vuetify';

const vuetify = createVuetify({ ssr: import.meta.env.SSR });

export default function setup(app: App) {
  app.use(vuetify);
}
```

Start trouve `src/react.setup.tsx` et `src/vue.setup.ts` (ou `.ts`, `.js`, `.jsx`) par leur nom.
Nommez un autre fichier avec `setup: 'src/theme.tsx'`, ou coupez-le avec `setup: false`. Un
composant imbriqué dans l'arbre React d'un autre fait partie de la même racine et n'est pas
enveloppé une seconde fois. Chaque racine a son propre préfixe `useId`, le même sur le serveur et
dans le navigateur : deux composants d'une même page ne partagent jamais un id. Sans start,
appelez `setupReactRoots(Setup)` de `@fluixi/react` ou `setupVueApps(setup)` de `@fluixi/vue`
avant tout rendu.

## Des composants React ou Vue dans les pages Fluixi

Un composant Vue est un composant monofichier ordinaire :

```vue
<!-- src/vue/Panel.vue -->
<script setup lang="ts">
defineProps<{ label: string }>();
const emit = defineEmits<{ save: [value: string] }>();
</script>

<template>
  <form @submit.prevent="emit('save', 'fait')">
    <h2>{{ label }}</h2>
    <slot />
    <button>Enregistrer</button>
  </form>
</template>
```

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
- Les enfants Fluixi arrivent comme enfants React ou comme slot par défaut de Vue. Des enfants
  qui ne sont que du texte (`<Button>Enregistrer {count()}</Button>`) arrivent comme une chaîne,
  se rendent sur le serveur et restent à jour.
- Une erreur que le composant ne traite pas atteint l'`ErrorBoundary` le plus proche.
- Le composant se place dans un `<fluixi-boundary>` en `display: contents`.
- L'enveloppe prend les props du composant : `fromReact` les lit dans le type React, `fromVue`
  dans le type Vue, émissions comprises en props `on`.
- `v-model` est une prop et son événement. Vue nomme l'événement `update:modelValue` : l'écouteur
  garde donc les deux-points, `modelValue={text()} onUpdate:modelValue={(v) => text.set(v)}`. De
  même pour un modèle nommé (`v-model:title` donne `title` et `onUpdate:title`).
- Seul le slot par défaut est rempli. Pour un composant à slots nommés (`#header`), écrivez un
  composant Vue qui les remplit et utilisez celui-là depuis Fluixi.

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

### Partager un état

Un composant React ou Vue lit un signal Fluixi avec `useSignal`, et l'écrit avec `set`. Gardez le
signal dans son propre module, pour que les deux côtés importent le même :

```ts
// src/state/likes.ts
import { signal } from '@fluixi/core';
export const likes = signal(0);
```

```tsx
// src/react/likes-button.tsx
import { useSignal } from '@fluixi/react';
import { likes } from '../state/likes';

export function LikesButton() {
  const n = useSignal(likes);
  return <button onClick={() => likes.set(n + 1)}>Aimé {n} fois</button>;
}
```

Une page Fluixi qui lit `likes()` se met à jour quand on clique le bouton React, et le bouton se
met à jour quand la page change le signal. En Vue, `useSignal` de `@fluixi/vue` renvoie une ref
en lecture seule.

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
  balisage envoyé par le serveur. Avec `load:client`, le serveur le laisse entièrement de côté :
  voir [Toute autre bibliothèque](#toute-autre-bibliothèque).
- Seules les balises sont enveloppées. `Panel` utilisé comme valeur reste le composant Vue.
  Passé à `Dynamic` ou par une prop, il s'affiche quand même, à travers `@fluixi/vue`.
- Les props sont typées d'après le composant, sous `vue-tsc`, comme avec `fromVue`. Une balise Vue
  accepte aussi ce que Vue transmet à l'élément racine : les écouteurs DOM (`onClick`, typé par
  événement), `id`, `title`, `role`, `tabindex`, `hidden`, `lang`, `dir`, `aria-*` et `data-*`.
  Une prop déclarée par le composant l'emporte ; les autres noms sont des erreurs.
- Un composant React est enveloppé quand son import se résout vers un des fichiers de
  `frameworks.react` ou dans un paquet listé. Les imports sont résolus par Vite : chemins
  relatifs, alias (`~/`, `paths` du tsconfig, `resolve.alias`) et paquets du workspace
  fonctionnent tous.
- Seul le plugin Vite du compilateur enveloppe les balises. Avec
  [le plugin Babel](/v1/fr/compiler#utiliser-babel-malgré-tout), enveloppez-les avec `fromReact`
  ou `fromVue`.
- Un composant React importé d'ailleurs échoue dans le navigateur avec une erreur qui nomme la
  correction. `@fluixi/ts-plugin` le signale dans l'éditeur et propose de l'envelopper avec
  `fromReact`.

## Bibliothèques d'interface

Les composants d'une bibliothèque s'utilisent comme balises dans une page Fluixi quand son paquet
est listé, ou quand ils viennent de vos fichiers React ou Vue. Deux règles les font fonctionner :

- Les composants feuilles s'utilisent directement. Un bouton, un champ, une puce, un sélecteur de
  date : listez le paquet et utilisez la balise, avec des enfants texte ou sans enfants.
- Composez les pièces d'une bibliothèque dans un fichier React ou Vue. Les pièces qui travaillent
  ensemble (`Dialog` avec `DialogTrigger` et `DialogContent`, `Select` avec `MenuItem`) se lisent
  par les enfants React, `cloneElement` ou un contexte. Écrites comme balises séparées dans une
  page Fluixi, chacune devient sa propre racine et elles ne se voient plus. Écrivez la boîte de
  dialogue ou le formulaire dans un fichier React ou Vue, et utilisez ce composant depuis Fluixi.

```tsx
// src/react/profile-dialog.tsx : les pièces se composent en React
import { Button } from '~/react/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '~/react/ui/dialog';

export function ProfileDialog(props: { name: string; onSave: (name: string) => void }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Modifier le profil</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{props.name}</DialogTitle>
        <Button onClick={() => props.onSave(props.name)}>Enregistrer</Button>
      </DialogContent>
    </Dialog>
  );
}
```

```tsx
// src/routes/profile.tsx : une seule balise dans la page Fluixi
import { ProfileDialog } from '../react/profile-dialog';

export default function Profile() {
  const name = $signal('Ada');
  return <ProfileDialog name={name()} onSave={(value) => name.set(value)} />;
}
```

### shadcn/ui

La CLI de shadcn ne reconnaît pas une application Fluixi. `fluixi add shadcn` écrit ce
qu'écrirait `shadcn init` : `components.json` avec ses alias sur `~/react`, le thème de shadcn
dans votre feuille de style (valeurs sombres sur `[data-theme='dark']`) et `tw-animate-css`. Il
faut React activé, Tailwind CSS v4 et un chemin `"~/*"` dans le tsconfig, ce que donne
`create-fluixi --react --tailwind` :

```bash
npx fluixi add shadcn                  # ou --css src/app.css, --no-install
npx shadcn@latest add button dialog    # arrive dans src/react/ui
```

Les composants sont des fichiers React, et `fluixi dev` leur donne leur ligne JSX. Un `<Button>`
s'utilise tel quel dans une page Fluixi ; une boîte de dialogue avec son déclencheur et son contenu
va dans un fichier React.

### MUI

Listez les paquets et placez `ThemeProvider` (et tout autre provider) dans `src/react.setup.tsx`,
comme plus haut. Les styles d'Emotion partent avec le balisage du serveur et passent dans le head à
l'hydratation ; ils ne demandent rien de plus.

```ts
frameworks: { react: { packages: ['@mui/material'] } },
```

### Vuetify

Vuetify veut son instance sur chaque application Vue : `createVuetify` dans `src/vue.setup.ts`,
comme plus haut, avec `ssr: import.meta.env.SSR`. Listez `vuetify` pour que le serveur l'inclue
avec son CSS :

```ts
frameworks: { vue: { packages: ['vuetify'] } },
```

### Toute autre bibliothèque

Les mêmes étapes valent pour une bibliothèque absente de cette page :

1. Installez-la et listez son paquet dans `frameworks.react.packages` ou
   `frameworks.vue.packages`. Le build serveur l'inclut alors avec son CSS.
2. Placez ce qu'elle demande autour des composants dans le module de configuration : un provider,
   un plugin, un client de requêtes. Ce module est chargé une fois par processus serveur : un état
   propre à un utilisateur créé au niveau du module est partagé par toutes les requêtes. Créez-le
   plutôt dans le composant de configuration. Chaque racine de premier niveau a sa propre copie de
   ce composant.
3. Utilisez ses composants feuilles comme balises, et composez le reste dans un fichier React ou
   Vue.
4. Vérifiez la page sans JavaScript. Certains composants envoient un balisage vide depuis le
   serveur et se remplissent quand le navigateur prend la main, comme la DataGrid de MUI : c'est le
   choix de la bibliothèque, et la page fonctionne une fois hydratée.

Une bibliothèque qui lit `window` ou `document` à l'import échoue pendant le rendu serveur, et
toute la page répond 500. Les autres stratégies `load:` ne retardent que le côté navigateur : le
serveur importe quand même le module. Marquez la balise `load:client` et le build serveur laisse le
module de côté ; le navigateur le charge une fois la page hydratée :

```tsx
import { ClientOnly } from '@fluixi/core';
import { PlacesMap } from '../react/places-map';

export default function Places() {
  return (
    <ClientOnly fallback={<p>Chargement de la carte</p>}>
      <PlacesMap load:client />
    </ClientOnly>
  );
}
```

`ClientOnly` n'est là que pour le contenu d'attente : le serveur envoie le fallback, qui reste
jusqu'au rendu de la carte. Chaque usage du composant dans le fichier demande `load:client`, car
un import sans lui ramène le module sur le serveur. Voir
[Stratégies de chargement](/v1/fr/load-strategies#loadclient).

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

- Un composant React ou Vue qui reçoit des enfants Fluixi contenant du balisage
  (`<Card><p>Salut</p></Card>`) se rend dans le navigateur seulement, pour l'instant. Les enfants
  texte se rendent sur le serveur. Les enfants React et le slot par défaut Vue d'un composant Fluixi se rendent
  sur le serveur, dans son balisage ; à l'hydratation, React ou Vue les rend à nouveau sur place.
- Avec le `renderToString` synchrone, un composant React ou Vue se rend dans le navigateur :
  `renderToStringAsync`, qu'utilise `@fluixi/start`, l'attend.
- Les props doivent donner le même balisage sur le serveur et dans le navigateur : pas de valeur
  aléatoire ni de date.
