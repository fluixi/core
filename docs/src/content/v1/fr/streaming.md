# Streaming

Avec le streaming, une page rendue sur le serveur part en plusieurs morceaux. Le visiteur voit la
page dès que ses données de route sont prêtes, avec un contenu d'attente là où des données plus
lentes chargent encore, et chaque morceau remplace son attente en arrivant. Sans lui, la page part
une fois toutes ses données chargées : la requête la plus lente décide du moment où quelque chose
s'affiche.

```ts
// fluixi.config.ts
export default defineConfig({
  stream: true,                  // ou { timeout: 5000 }
});
```

## Ce que contient le premier morceau

Le premier morceau, le shell, attend ce sans quoi la page ne peut pas s'afficher : les modules de
la route et son `routeData`. Tout ce qui, dans un `<Suspense>`, charge encore part sous la forme
de son fallback, puis arrive en streaming.

```tsx
// src/routes/account.tsx
export function routeData() {
  return getAccount();                       // dans le shell
}

export default function Account() {
  const account = useRouteData<Account>();
  const activity = $resource(getActivity);   // en streaming

  return (
    <main>
      <h1>{account()?.name}</h1>
      <Suspense fallback={<p>Chargement de l'activité</p>}>
        <ActivityList items={activity()} />
      </Suspense>
    </main>
  );
}
```

Le titre, le code de statut, les en-têtes et les feuilles de style dont le shell a besoin partent
avec lui. Les feuilles de style d'un morceau arrivent avec ce morceau, et son contenu reste caché
jusqu'à ce qu'elles soient chargées.

Pour garder une ressource dans le shell, marquez-la critique :

```ts
const plan = $resource(getPlan, { critical: true });
```

## Règles

- Le contenu du shell ne doit pas lire de données qu'une frontière envoie en streaming. Un nœud
  envoyé ne peut plus changer ; en développement, Fluixi signale le composant et le nœud qui l'a
  tenté. Rendez ces données critiques, ou placez le nœud dans la frontière.
- Les données qui fixent le titre ou le code de statut doivent être dans le shell : un morceau
  arrive après leur envoi.
- Les cookies et les en-têtes partent avec le shell. Le travail serveur d'une frontière ne peut
  pas poser de cookie ; en développement, un en-tête posé trop tard est signalé.

## Morceaux lents ou en échec

Une frontière qui n'est pas résolue après `timeout` (10 000 ms par défaut) reste sur son fallback,
et le navigateur charge ses données une fois la page hydratée. Une frontière dont les données
échouent affiche son `ErrorBoundary` dans le navigateur, et le serveur journalise l'erreur.

La page s'hydrate une fois la réponse entièrement arrivée. Jusque-là elle est visible, et les
clics et frappes faits dessus sont rejoués après l'hydratation (`eventReplay`).

## Content Security Policy

Le stream écrit de petits scripts en ligne qui mettent chaque morceau en place. Avec une politique
qui exige un nonce, placez le nonce de la requête dans ses locals depuis un middleware : chaque
script écrit par le stream le porte.

```ts
// src/middleware.ts
import { defineMiddleware, getRequestLocals } from '@fluixi/start';

export default defineMiddleware(async (request, next) => {
  const nonce = crypto.randomUUID();
  getRequestLocals(request).nonce = nonce;
  const response = await next();
  const headers = new Headers(response.headers);
  headers.set('content-security-policy', `script-src 'nonce-${nonce}'`);
  return new Response(response.body, { status: response.status, headers });
});
```

## Où il ne s'applique pas

- La [génération statique](/v1/fr/static-generation) écrit des pages entières : un fichier n'a
  rien à attendre.
- Une application construite avec `ssr: false` n'envoie pas de balisage serveur, donc rien à
  streamer.
- Un reverse proxy qui met les réponses en tampon retient les morceaux jusqu'à la fin. Avec nginx,
  mettez `proxy_buffering off` sur la location de l'application.

Le développement streame comme la production.
