# Tutoriel : une application de réservation

En cinq minutes environ, vous construisez une petite application pour réserver des chambres : une
liste lue sur le serveur, une page par chambre dont le prix suit ce que vous tapez, et un
formulaire qui la réserve. En chemin, vous rencontrez ce dont la plupart des applications Fluixi
sont faites : fonctions serveur, données de route, signaux et actions.

Il vous faut Node 20.19 ou plus récent.

## 1. Créer l'application

```bash
npm create fluixi@latest rooms -- --ssr --jsx --no-ui --no-css --no-frameworks --no-auth
cd rooms
npm install
npm run dev
```

Ouvrez http://localhost:3000. `npm run dev` écrit aussi `fluixi.d.ts`, qui déclare ce qu'une
application utilise sans import : `$signal`, `$memo`, `For`, `Show`, `Link`.

Supprimez `src/routes/about.tsx`, et dans `src/app.tsx` remplacez les deux liens du `<nav>` par
un seul :

```tsx
<Link href="/">Rooms</Link>
```

## 2. Garder les données sur le serveur

Créez `src/data/rooms.ts` :

```ts
// src/data/rooms.ts
"use server";

export interface Room {
  id: string;
  name: string;
  price: number;
  booked: number;
}

const rooms: Room[] = [
  { id: 'garden', name: 'Garden room', price: 90, booked: 0 },
  { id: 'loft', name: 'Loft', price: 140, booked: 0 },
  { id: 'suite', name: 'Suite', price: 220, booked: 0 },
];

export async function listRooms() {
  return rooms;
}

export async function findRoom(id: string) {
  return rooms.find((room) => room.id === id);
}

export async function bookRoom(fields: { id: string; guest: string; nights: string }) {
  const room = rooms.find((r) => r.id === fields.id);
  const nights = Number(fields.nights);
  if (!room || !fields.guest || !(nights >= 1)) {
    throw Object.assign(new Error('Invalid booking'), { status: 422, code: 'invalid_booking' });
  }
  room.booked += nights;
  return { guest: fields.guest, nights, total: nights * room.price };
}
```

`"use server"` en tête de fichier fait de chaque fonction du fichier une
[fonction serveur](/v1/fr/server-functions). Leur corps ne s'exécute que sur le serveur ; le
navigateur reçoit de petits stubs qui les appellent. Ici les chambres vivent en mémoire et
repartent de zéro au redémarrage du serveur ; une vraie application lirait une base de données au
même endroit.

Puis `src/data/queries.ts`, qui dit comment les pages s'en servent :

```ts
// src/data/queries.ts
import { action, cache } from '@fluixi/start/router';
import { bookRoom, findRoom, listRooms } from './rooms';

export const getRooms = cache(listRooms, 'rooms');
export const getRoom = cache(findRoom, 'room');
export const book = action(bookRoom, 'room.book', { invalidates: ['rooms', 'room'] });
```

- `cache` donne un nom à chaque lecture. Deux pages qui demandent la même chambre partagent une
  requête, et c'est ce nom qu'une action invalide.
- `action` enveloppe la réservation pour qu'un formulaire puisse l'appeler et suivre sa
  progression. Après une réservation, `invalidates` recharge chaque page qui affiche des chambres.

## 3. Lister les chambres

Remplacez `src/routes/index.tsx` :

```tsx
// src/routes/index.tsx
import { useRouteData } from '@fluixi/start/router';
import { getRooms } from '../data/queries';
import type { Room } from '../data/rooms';

export function routeData() {
  return getRooms();
}

export default function Rooms() {
  const rooms = useRouteData<Room[]>();

  return (
    <section>
      <h1>Rooms</h1>
      <ul>
        <For each={rooms()}>
          {(room) => (
            <li>
              <Link href={`/rooms/${room.id}`}>{room.name}</Link>, {room.price} € a night
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
```

`routeData` s'exécute avant le rendu de la page : sur le serveur à la première visite, dans le
navigateur quand vous naviguez. La page lit son résultat avec `useRouteData`. `For` affiche la
liste et `Link` navigue sans recharger la page.

## 4. Une page par chambre

Créez `src/routes/rooms/[id].tsx`. Les crochets font de `id` un paramètre : ce fichier répond à
`/rooms/garden`, `/rooms/loft` et à tout autre identifiant.

```tsx
// src/routes/rooms/[id].tsx
import { ActionForm, useRouteData, useSubmission } from '@fluixi/start/router';
import { book, getRoom } from '../../data/queries';
import type { Room } from '../../data/rooms';

export function routeData({ params }: { params: () => { id: string } }) {
  return getRoom(params().id);
}

export default function RoomPage() {
  const room = useRouteData<Room>();
  const nights = $signal(2);
  const total = $memo(() => nights() * (room()?.price ?? 0));
  const submission = useSubmission(book);

  return (
    <Show when={room()} fallback={<p>No such room.</p>}>
      <section>
        <h1>{room()!.name}</h1>
        <p>{room()!.price} € a night, {room()!.booked} nights booked so far.</p>

        <ActionForm action={book}>
          <input type="hidden" name="id" value={room()!.id} />
          <label>
            Your name <input name="guest" required />
          </label>
          <label>
            Nights{' '}
            <input
              name="nights"
              type="number"
              min="1"
              value={nights()}
              onInput={(event) => nights.set(Number(event.currentTarget.value))}
            />
          </label>
          <p>Total: {total()} €</p>
          <button disabled={!!submission()?.pending}>Book</button>
        </ActionForm>

        <Show when={submission()?.result}>
          {(done) => <p>Booked for {done.guest}: {done.nights} nights, {done.total} €.</p>}
        </Show>
        <Show when={submission()?.error}>
          <p>Check your name and the number of nights.</p>
        </Show>
      </section>
    </Show>
  );
}
```

Changez le nombre de nuits et le total suit. `nights` est un [signal](/v1/fr/signals) et `total`
un [mémo](/v1/fr/derived-values) qui en dérive. Le composant s'exécute une fois ; la saisie met à
jour le seul nœud de texte qui affiche le total, et rien d'autre.

`ActionForm` envoie les champs à `book` sous forme d'objet. Pendant l'appel, `useSubmission(book)`
le signale en cours, puis donne son résultat, ou son erreur quand le serveur refuse la
réservation. Le nombre de nuits réservées se met à jour tout seul, parce que l'action a invalidé la
chambre.

La réservation refuse une saisie invalide avec un 422 et un `code` : un refus arrive à la page
comme erreur de la soumission, là où un plantage ne dirait que « Internal Server Error » en
production.

Le formulaire fonctionne aussi avant le chargement de JavaScript. Il est envoyé à la page
elle-même, le serveur exécute `book` et renvoie la page avec la soumission, et le navigateur
reprend de là.

`Show` affiche ses enfants quand `when` est vrai. Avec une fonction en enfant, la fonction reçoit
la valeur, déjà vérifiée.

## 5. La construire

```bash
npm run build
npm start
```

Le serveur de production rend les mêmes pages depuis `dist/`.

## Pour aller plus loin

- [Apportez un composant React ou Vue](/v1/fr/react-and-vue) dans l'une de ces pages.
- [Validez le formulaire](/v1/fr/routing#mutations) avec `@fluixi/forms` avant qu'il atteigne le
  serveur.
- L'[authentification](/v1/fr/authentication), pour que seuls les clients connectés réservent.
- Le [streaming](/v1/fr/streaming) et le [cache](/v1/fr/caching) quand les données grandissent.
- Le [déploiement](/v1/fr/deployment) pour la mettre en ligne.
