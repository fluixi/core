# Routage

`@fluixi/start` fournit un **routage par fichiers** : les fichiers de `src/routes/`
deviennent des routes.

```
src/routes/
  index.tsx          →  /
  about.tsx          →  /about
  users/
    layout.tsx       →  englobe tout ce qui est sous /users
    index.tsx        →  /users
    [id].tsx         →  /users/:id
  blog/
    [...slug].tsx    →  /blog/* (attrape-tout)
  (auth)/
    login.tsx        →  /login   (le groupe n'apparaît pas dans l'URL)
```

Quatre conventions, et c'est toute la couche fichier :

| Fichier | Signification |
| --- | --- |
| `index.tsx` | le chemin du dossier lui-même |
| `[id].tsx` | un segment dynamique, exposé comme `:id` |
| `[...slug].tsx` | attrape-tout, correspond au reste du chemin |
| `layout.tsx` | englobe les routes voisines et situées en dessous |
| `(nom)/` | **regroupement seul**, organise les fichiers sans ajouter de segment d'URL |

Un groupe `(auth)` est aplati : `(auth)/login.tsx` sert `/login`, pas `/auth/login`. Il
existe pour qu'un ensemble de routes partage un dossier, et, si vous en ajoutez un, un
`layout.tsx`, sans que ce dossier apparaisse dans l'URL.

## Segments dynamiques et paramètres

`[param]` capture un segment. `useParams` renvoie un **accesseur**, car naviguer entre deux
correspondances de la même route change les paramètres sans démonter le composant :

```tsx
import { useParams } from '@fluixi/start/router';

export default function Post() {
  const params = useParams<{ slug: string }>();
  return <h1>{params().slug}</h1>;
}
```

Des hooks apparentés, pour des besoins plus étroits :

```tsx
const id = useParam('id');                    // un paramètre, en accesseur
const own = useLevelParams();                 // seulement ceux introduits à ce niveau
const matched = useMatch(() => '/users/:id'); // ce motif correspond-il actuellement ?
```

## Layouts imbriqués

Un `layout.tsx` englobe ses routes enfants autour d'un `<Outlet/>` :

```tsx
import { Outlet } from '@fluixi/start/router';

export default function UsersLayout() {
  return (
    <div class="users">
      <Sidebar />
      <Outlet />
    </div>
  );
}
```

Un layout reste monté pendant la navigation entre les routes qu'il contient : l'état qu'il
détient, une position de défilement, un panneau ouvert, une liste chargée, survit à la
transition. C'est la raison principale d'en utiliser un.

## Navigation

`<Link>` navigue côté client ; un `<a href>` simple recharge la page entière.

```tsx
import { Link } from '@fluixi/start/router';

<Link href="/about">À propos</Link>
<Link href="/users/42" replace>Remplacer l'entrée d'historique</Link>
<Link href="/docs" activeClass="on">Docs</Link>
```

`activeClass` s'applique tant que le lien correspond au chemin courant : une mise en
évidence de navigation ne demande aucun câblage supplémentaire. `active` prend le pas sur
cette décision quand il vous faut autre chose qu'une correspondance exacte. `A` est un
alias de `Link`.

Pour naviguer par programme :

```tsx
import { useNavigate } from '@fluixi/start/router';

const navigate = useNavigate();
navigate('/dashboard');
navigate('/login', { replace: true });
```

### Les liens que vous n'avez pas écrits

`<Link>` couvre les liens que vous écrivez en JSX. Il ne peut rien pour ceux qui arrivent
sous forme de balisage, du markdown rendu, une réponse de CMS, tout ce qui est inséré via
`innerHTML`. Ce sont de simples ancres, sans rien à quoi se rattacher : chacune recharge
la page entière. `useLinkNavigation` renvoie un seul gestionnaire délégué, posé sur le
conteneur qui les contient :

```tsx
import { useLinkNavigation } from '@fluixi/start/router';

const onClick = useLinkNavigation();

<article onClick={onClick} innerHTML={doc.html} />
```

Les ancres restent des ancres. Clic du milieu, ouverture dans un nouvel onglet, « copier
l'adresse du lien » et les robots d'indexation continuent de fonctionner : les éléments ne
sont pas modifiés et seul un clic gauche simple est intercepté. Les `href` relatifs sont
résolus par rapport au document courant, donc un `./guide` écrit en markdown arrive au bon
endroit.

Ce qui est laissé au navigateur, délibérément :

| | |
|---|---|
| Clics avec modificateur, tout bouton autre que le principal | C'est ainsi qu'on demande un nouvel onglet |
| Un événement déjà annulé par un autre gestionnaire | Quelque chose en amont a tranché |
| `target`, `download`, `rel="external"` | Le balisage a déjà dit ce qu'il voulait |
| `mailto:`, `tel:`, tout schéma non http | Relève du système |
| Une autre origine | Ce n'est pas à nous de router |
| Une ancre interne à la page courante | C'est le défilement du navigateur, l'intercepter casse les ancres internes |

`shouldNavigate` exclut une section qui doit se charger comme un document, un autre
bundle, une zone d'administration rendue côté serveur :

```tsx
const onClick = useLinkNavigation({
  shouldNavigate: (url) => !url.pathname.startsWith('/admin'),
});
```

Il accepte aussi `replace`, comme `<Link>`.

### Emplacement et chaîne de requête

`useLocation()` renvoie un objet vivant : lisez les propriétés directement, sans appel :

```tsx
const location = useLocation();
location.pathname;   // réactif
```

`useSearchParams` est une paire lecture/écriture. Mettre une clé à `null` la supprime :

```tsx
const [params, setParams] = useSearchParams();

params().page;                        // « 2 »
setParams({ page: '3' });             // ?page=3
setParams({ page: null });            // la supprime
setParams({ page: '1' }, { replace: true });
```

### Préchargement à l’intention

Un `<Link>` commence à charger le code de sa route cible quand le pointeur l’atteint, qu’il
reçoit le focus ou qu’un doigt le touche : le clic trouve le code prêt. Seulement le code : les
données de la route se chargent toujours à la navigation. Chaque chemin ne se charge qu’une
fois. `<Link preload={false}>` le désactive pour un lien. Pour une navigation qui ne passe pas
par un lien (une ligne cliquable, une palette de commandes), `usePreloadRoute()` renvoie la même
fonction :

```tsx
const preload = usePreloadRoute();
<tr onPointerEnter={() => preload(`/orders/${row.id}`)} onClick={() => navigate(`/orders/${row.id}`)}>
```

### Lecteurs d’écran

Une navigation côté client change la page sans en charger une : un lecteur d’écran ne dirait
rien. Le routeur annonce donc chaque nouvelle page, une fois affichée : son titre s’il a
changé, sinon son premier `h1`, sinon son chemin. Le focus passe au `<main>` de la page, pour
que les utilisateurs du clavier et des lecteurs d’écran reprennent au nouveau contenu. Rien de
cela au premier chargement, que le navigateur annonce, ni quand seuls la requête ou le hash
changent sur la même page.

L’annonce vit dans un élément caché `<fluixi-route-announcer>` sur `<body>`, hors de
l’application. Pour dire quelque chose de plus précis, appelez `announce` pendant le rendu de
la page ; hors navigation, le texte est dit aussitôt :

```tsx
import { announce } from '@fluixi/start/router';

announce(`Résultats : ${orders().length} commandes`);
announce('Commande enregistrée');
```

`<Router announce={{ focus: 'h1' }}>` place le focus sur le premier titre,
`{ focus: false }` le laisse où il est, et `announce={false}` désactive le tout.

## Charger des données

Un fichier de route peut exporter `routeData`, et le plus proche est disponible via
`useRouteData` :

```tsx
export function routeData({ params }) {
  return getUser(params().id);   // params est un accesseur, pas un objet simple
}

export default function User() {
  const user = useRouteData<User>();
  return <h1>{user()?.name}</h1>;
}
```

Le routeur garde la page actuelle à l'écran jusqu'à l'arrivée des données de la route suivante,
puis bascule : ni page vide ni flash de chargement entre deux routes. Les données d'un layout se
chargent une fois et restent pendant que vous passez d'un enfant à l'autre.

### Progression

`useIsRouting` vaut true du début d'une navigation jusqu'à ce que la route d'arrivée ait ses
modules et ses données. `delay` retient le `true`, pour qu'une navigation rapide n'affiche rien :

```tsx
const routing = useIsRouting({ delay: 120 });

<div class="progress" data-active={() => (routing() ? '' : undefined)} />
```

Placez une seule barre de progression dans le layout racine ; chaque navigation et chaque
chargement de données s'y rapportent.

### Échecs

Une route dont les données échouent lève l'erreur là où la page les lit : le `ErrorBoundary` le
plus proche affiche l'échec au lieu d'une page vide.

```tsx
<ErrorBoundary fallback={(error, reset) => <Failed error={error} onRetry={reset} />}>
  <Outlet />
</ErrorBoundary>
```

La limite attrape aussi les erreurs levées plus tard, par un effet bien après la construction de
la page. `reset` rend de nouveau les enfants.

Sans limite de votre part au-dessus d'une route, le routeur place la sienne. La route en échec
est remplacée par une courte vue d'erreur, les layouts autour restent, et l'erreur est écrite dans
le journal. La vue ne montre rien de l'erreur elle-même, qui peut nommer des fichiers ou des
hôtes. Passez `error` au Router pour la vôtre :

```tsx
<Router routes={routes} error={(error, reset) => <Failed error={error} onRetry={reset} />} />
```

Naviguer vers une autre page efface l'erreur, celle de votre limite comme celle du routeur. Quand
le serveur rend une page en échec, avec votre repli ou la vue du routeur, la réponse est une 500,
ou le `status` propre à l'erreur quand elle en a un entre 400 et 599. Des données qui n'ont rien
trouvé peuvent le dire :

```ts
export const routeData = async ({ params }) => {
  const order = await findOrder(params.id);
  if (!order) throw Object.assign(new Error('order not found'), { status: 404 });
  return order;
};
```

La réponse est alors une 404 et la vue intégrée est celle d'une adresse inconnue. L'option `error`
et votre repli reçoivent l'erreur, statut compris, pour distinguer les cas. Un repli qui veut un
autre statut le fixe avec `setResponseStatus` de `@fluixi/dom`.

### Cache et dépendances

`cache` garde les résultats d'une fonction par nom et arguments, partage une seule requête entre
les lecteurs, et `revalidate('user')` les retire et recharge les routes à l'écran. Une route peut
aussi déclarer avec `routeDeps` les valeurs de toute l'application dont ses données dépendent. Les
deux sont décrits dans [Mise en cache des données](/v1/fr/caching).

Pour des données qui ne sont pas liées à une route, `createAsync` transforme un fetcher en
ressource :

```tsx
import { createAsync, cache } from '@fluixi/start/router';

const getUser = cache((id: string) => fetchUser(id), 'user');

const user = createAsync(() => getUser(props.id));
```

## Mutations

`action` enveloppe une mutation pour que sa progression soit observable :

```tsx
import { action, useSubmission, ActionForm } from '@fluixi/start/router';

const save = action(async (fields: { name: string }) => {
  await updateProfile(fields);
}, 'save-profile', { invalidates: ['profile'] });

function Profile() {
  const submission = useSubmission(save);

  return (
    <ActionForm action={save}>
      <input name="name" />
      <button disabled={!!submission()?.pending}>Save</button>
    </ActionForm>
  );
}
```

Utilisez `<ActionForm>`, pas un `<form action={save}>` simple : l'action est une fonction, et
un attribut `action` doit être une URL. `<ActionForm>` rassemble les champs dans un objet,
appelle l'action sans navigation, et émet quand même `method="post"` avec l'adresse de
l'action dans le balisage, si bien qu'une soumission fonctionne avant le chargement du
JavaScript.

### Avant le chargement de JavaScript

L'adresse est la page elle-même avec le nom de l'action, `?_action=save-profile`, plus les
arguments liés avec `with`. Le serveur exécute l'action avec les champs, puis rend la page avec
sa soumission : `useSubmission` donne son `result`, ou son `error` avec le `status` et le
`code`, et la page s'hydrate à partir de là.

- Seul un envoi depuis votre propre site s'exécute : un envoi avec un autre `Origin`, ou sans
  indication de sa provenance, reçoit un 403.
- Un refus (une erreur avec un `status` 4xx) garde son statut, son `code` et son message. Toute
  autre erreur s'affiche « Internal Server Error » en production, comme via une fonction serveur.
- `throw redirect('/rooms')` dans l'action y envoie le navigateur, pour une adresse de votre site.
- L'action est retrouvée par son nom une fois son module chargé. Définissez-la dans un module que
  la page importe, comme pour le navigateur.
- Les champs reviennent dans les données de la page comme `input` de la soumission ; les fichiers
  envoyés atteignent l'action mais n'y figurent pas.

`<ActionForm>` envoie les champs tels quels. Quand il faut les vérifier d'abord (obligatoire,
une adresse e-mail, une longueur), utilisez `Form` de `@fluixi-ui/form` avec un formulaire
`@fluixi/forms` et la même action : il valide, affiche chaque erreur sous son champ, et
n'appelle l'action qu'avec des valeurs vérifiées. Il garde lui aussi `method="post"` et l'URL
de l'action dans le balisage.

```tsx
import { createField, createForm, standardValidator } from '@fluixi/forms';
import { Form, FormField } from '@fluixi-ui/form';

const form = createForm({ name: createField('', { validators: [standardValidator(nameSchema)] }) });

<Form form={form} action={save} novalidate>
  <FormField control={form.get('name')} label="Nom" />
  <button type="submit">Enregistrer</button>
</Form>
```

Nommez chaque action : le nom sert à suivre ses soumissions, et deux actions sans nom les
partageraient. `invalidates` liste les données en cache qu'un succès change, pour que les pages
qui les affichent se rechargent.

`useSubmission` rapporte le dernier appel, en cours, résultat, erreur, avec `retry` et `clear` :
ce qu'il faut à un formulaire pour désactiver son bouton et afficher un échec sans le suivre à la
main.

### Mises à jour optimistes

`useSubmissions` liste chaque appel encore en cours, et ceux qui ont échoué, une entrée par appel :
des appels simultanés ne s'écrasent pas. Affichez les lignes du serveur, puis les appels en cours
sous la même forme :

```tsx
const moves = useSubmissions(moveDeal);

const rows = $memo(() => [
  ...deals(),
  ...moves().filter((s) => s.pending).map((s) => ({ ...s.input, pending: true })),
]);
```

Un appel réussi quitte la liste et la ligne du serveur prend sa place. Un appel qui échoue cesse
d'être en cours, il quitte donc de lui-même les lignes optimistes, et reste dans la liste avec son
`error` jusqu'à `retry()` ou `clear()`.

Ensuite : **[Fonctions serveur](/v1/fr/server-functions)**.
