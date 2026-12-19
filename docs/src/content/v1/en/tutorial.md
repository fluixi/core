# Tutorial: a booking app

In about five minutes you build a small app to book rooms: a list read on the server, a page per
room whose price updates as you type, and a form that books it. Along the way you meet the pieces
most Fluixi apps are made of: server functions, route data, signals and actions.

You need Node 20.19 or later.

## 1. Create the app

```bash
npm create fluixi@latest rooms -- --ssr --jsx --no-ui --no-css --no-frameworks --no-auth
cd rooms
npm install
npm run dev
```

Open http://localhost:3000. `npm run dev` also writes `fluixi.d.ts`, which declares what an app
uses without importing: `$signal`, `$memo`, `For`, `Show`, `Link`.

Delete `src/routes/about.tsx`, and in `src/app.tsx` replace the two links in the `<nav>` with one:

```tsx
<Link href="/">Rooms</Link>
```

## 2. Keep the data on the server

Create `src/data/rooms.ts`:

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

`"use server"` at the top makes every function in the file a [server function](/v1/en/server-functions).
Their bodies run on the server only; the browser gets small stubs that call them. The rooms live in
memory here, so they reset when the server restarts; a real app would read a database in the same
place.

Then `src/data/queries.ts`, which says how the pages use them:

```ts
// src/data/queries.ts
import { action, cache } from '@fluixi/start/router';
import { bookRoom, findRoom, listRooms } from './rooms';

export const getRooms = cache(listRooms, 'rooms');
export const getRoom = cache(findRoom, 'room');
export const book = action(bookRoom, 'room.book', { invalidates: ['rooms', 'room'] });
```

- `cache` gives each read a name. Two pages asking for the same room share one request, and a
  name is what an action invalidates.
- `action` wraps the booking so a form can call it and show its progress. After a booking,
  `invalidates` reloads every page showing rooms.

## 3. List the rooms

Replace `src/routes/index.tsx`:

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

`routeData` runs before the page renders, on the server for the first visit and in the browser
when you navigate. The page reads its result with `useRouteData`. `For` renders the list and
`Link` navigates without reloading the page.

## 4. A page per room

Create `src/routes/rooms/[id].tsx`. The brackets make `id` a parameter, so this file answers
`/rooms/garden`, `/rooms/loft` and every other id:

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

Change the number of nights and the total follows. `nights` is a [signal](/v1/en/signals) and
`total` a [memo](/v1/en/derived-values) derived from it. The component runs once; typing updates
the one text node that shows the total, and nothing else.

`ActionForm` sends the fields to `book` as an object. While it runs, `useSubmission(book)` reports
it as pending, then gives its result, or its error when the server refuses the booking. The count
of booked nights updates by itself, because the action invalidated the room.

The booking refuses bad input with a 422 and a `code`: a refusal reaches the page as the
submission's error, where a crash would only say "Internal Server Error" in production.

The form works before JavaScript has loaded too. It posts to the page itself, the server runs
`book` and sends the page back with the submission, and the browser carries on from there.

`Show` renders its children when `when` is truthy. With a function child, the function receives
the value, already checked.

## 5. Build it

```bash
npm run build
npm start
```

The production server renders the same pages from `dist/`.

## Where to go next

- [Bring a React or Vue component](/v1/en/react-and-vue) into one of these pages.
- [Validate the form](/v1/en/routing#mutations) with `@fluixi/forms` before it reaches the server.
- [Authentication](/v1/en/authentication), so only signed-in guests can book.
- [Streaming](/v1/en/streaming) and [caching](/v1/en/caching) as the data grows.
- [Deployment](/v1/en/deployment) to put it online.
