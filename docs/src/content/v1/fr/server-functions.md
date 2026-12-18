# Fonctions serveur

Marquez une fonction `"use server"` et son corps ne s'exécute **que sur le serveur**. Le
compilateur le retire du bundle client et remplace l'appel par un RPC typé : secrets et
accès à la base de données n'atteignent jamais le navigateur.

```ts
async function getUser(id: string) {
  "use server";
  return db.users.find(id); // s'exécute sur le serveur
}

// Appelez-la comme une fonction asynchrone ordinaire :
const user = await getUser("42"); // POST vers /_server en coulisses
```

Le site d'appel ne change pas de forme : c'est un `await` ordinaire renvoyant des données
ordinaires. Ce qui change, c'est l'endroit où le corps s'exécute.

## Ce que fait le compilateur

La directive est toute l'API. À la compilation, le corps est retiré du bundle client et
remplacé par un talon qui poste ses arguments au serveur, où le vrai corps s'exécute avant
que le résultat ne revienne.

Deux conséquences en découlent, et elles sont à l'origine de la plupart des surprises :

- **Arguments et valeurs de retour traversent le réseau** : ils doivent être
  sérialisables. Passer une instance de classe, une fonction, un nœud DOM ou un signal ne
  fonctionnera pas, envoyez des données simples.
- **Le corps n'est plus dans le client**, donc tout ce qu'il capture disparaît aussi. Les
  imports utilisés uniquement dans des fonctions serveur sont retirés du bundle navigateur :
  c'est précisément pourquoi un client de base de données peut être importé en tête d'un
  fichier de route.

Faites toujours `await`. Comme l'appel devient une requête réseau, le résultat est une
promesse même là où le corps d'origine était synchrone.

## Un fichier entier

Placez `"use server"` en tête d'un fichier et chaque fonction qu'il exporte devient une
fonction serveur. Le navigateur reçoit un module de stubs et rien d'autre du fichier : ses
imports, ses fonctions utilitaires et son état restent sur le serveur. Les exports de types
sont conservés.

```ts
"use server";
import { db } from "./db.server";

export async function getUser(id: string) {
  return db.users.find(id);
}

export const saveUser = async (user: User) => db.users.put(user);
```

Le fichier n'exporte que des fonctions qu'il déclare. Une constante, un export par défaut ou
une réexportation fait échouer le build en nommant l'export en cause. La directive ne compte
que comme première instruction : des commentaires peuvent la précéder, mais un
`"use server"` en commentaire n'est pas une directive, ni dans un fichier ni dans le corps
d'une fonction.

Un fichier `*.server.ts` qui commence par `"use server"` peut être importé depuis le code
client.

## Contexte de requête

Dans une fonction serveur, vous pouvez atteindre la requête courante, en-têtes, cookies,
URL :

```ts
import { getRequestEvent } from '@fluixi/server';

async function whoAmI() {
  "use server";
  const event = getRequestEvent();
  return event?.request.headers.get('authorization');
}
```

`getRequestEvent()` renvoie `undefined` quand aucune requête n'est en cours : le chaînage
optionnel ci-dessus n'est donc pas décoratif, le même module peut être importé pendant un
prérendu au moment du build.

Le contexte étant lié à la requête, lisez-le **avant** le premier `await` dans les flux
complexes, et transmettez ce dont vous avez besoin plutôt que d'y revenir plus tard.

## Erreurs

Une exception levée côté serveur rejette l'appel avec une `ServerFunctionError` (de
`@fluixi/start`), qui porte `status`, `code` et `details`. Ce qui l'atteint dépend de ce qui a
été levé :

- **Un refus**, une erreur dont le `status` est un 4xx, arrive avec ce statut et les `code` et
  `details` de l'erreur. C'est la façon de dire au client quelque chose qu'il peut traiter :

  ```ts
  throw Object.assign(new Error('quota reached'), { status: 403, code: 'quota', details: { limit: 10 } });
  // au site d'appel : err.status === 403, err.code === 'quota', err.details.limit === 10
  ```

- **Tout le reste** est une 500. En développement, son message arrive dans `code` ; en
  production, rien n'en arrive, et l'erreur est écrite dans le journal du serveur : un échec
  interne ne peut pas divulguer de chemins ni de requêtes au navigateur.

Aucune autre propriété de l'erreur levée ne traverse le réseau, et la pile jamais.

## Actions de formulaire

`@fluixi/forms` transforme une fonction serveur en `<form action>` à amélioration
progressive : elle fonctionne avant le chargement de JavaScript. Pour le flux de mutation
du routeur, état en attente, réessai, voir [`action` et `<ActionForm>`](/v1/fr/routing).

Ensuite : **[Routes d'API](/v1/fr/api-routes)**.
