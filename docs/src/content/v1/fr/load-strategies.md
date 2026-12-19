# Stratégies de chargement

`resolve` dit **d'où** vient un composant. `load:` dit **quand** son code doit être
récupéré.

Les deux sont séparés parce qu'ils varient indépendamment. L'emplacement de
`<RevenueChart>` est le même partout et relève de la configuration ; savoir si *cette
utilisation-ci* doit attendre le viewport est une propriété de l'utilisation.

```tsx
<Summary total={total()} />                    {/* eager, chunk d'entrée */}
<ExportDialog load:interaction />              {/* chunk dédié, à la première interaction avec lui */}
<AuditLog load:media="(min-width: 1024px)" />  {/* chunk dédié, bureau uniquement */}
<RevenueChart load:visible="200px" />          {/* chunk dédié, juste avant l'affichage */}
```

Pas d'import, pas de `lazy()`, pas de composant enveloppe. Le compilateur émet l'import
dynamique et la liaison différée.

## Les stratégies

| Directive | Quand le module est récupéré |
| --- | --- |
| `load:eager` | Immédiatement, dans le chunk parent. Le défaut. |
| `load:idle` | Quand le navigateur devient inactif. |
| `load:visible` | Quand l'élément approche du viewport. |
| `load:interaction` | À la première interaction avec le composant. |
| `load:media` | Quand une media query correspond. |
| `load:never` | Jamais, aucun code client. |
| `load:client` | Dès que la page s'exécute, et jamais sur le serveur. |

Le serveur rend un composant différé en entier, sauf avec `load:client`. Tant que son code n'est pas
arrivé, la page garde à sa place ce que le serveur a envoyé : visible, mais pas encore
interactif. Une fois le code chargé, le composant se rend et prend le relais. Un composant
`load:media` dont la requête ne correspond jamais garde le contenu du serveur pour de bon. Sur une
page atteinte par navigation côté client il n'y a pas de contenu serveur : l'emplacement reste
vide jusqu'au chargement du code, et pour `load:never`, qui n'a pas de code dans le build
navigateur, il reste vide.

### `load:visible`

Accepte une marge optionnelle, transmise comme `rootMargin` de l'observateur :

```tsx
<RevenueChart load:visible />          {/* à l'intersection */}
<RevenueChart load:visible="200px" />  {/* 200px en avance */}
```

Préférez la marge. Démarrer la récupération exactement à l'intersection revient à faire
attendre l'utilisateur devant un espace vide pendant que le réseau travaille.

### `load:interaction`

Le chargement part à la première interaction avec le composant : les événements sont écoutés
sur le HTML que le serveur a rendu pour lui. Ce que l'utilisateur y fait avant l'arrivée du code (le clic qui suit le
`pointerdown`, le texte saisi dans un champ) est rejoué sur le composant une fois rendu : l'interaction
qui l'a réveillé n'est pas perdue. Rendu dans le navigateur à la place (une page atteinte par une
navigation côté client, ou une application sans rendu serveur), le composant n'a encore rien sur
la page, et la première interaction n'importe où sur la page le déclenche. Un composant
enveloppé avec `deferred()` et doté d'un élément comme `fallback` écoute sur cet élément.

Par défaut `pointerdown`, `focusin` et `keydown`, les trois qui précèdent de façon fiable une
véritable interaction, au clavier comme au pointeur. Nommez les vôtres pour restreindre :

```tsx
<ExportDialog load:interaction />
<ExportDialog load:interaction="pointerdown" />
```

### `load:media`

La requête est obligatoire, faute de défaut sensé :

```tsx
<AuditLog load:media="(min-width: 1024px)" />
```

### `load:never`

L'affirmation que le composant n'a aucune place dans le bundle client, sortie rendue côté
serveur uniquement. Contrairement aux autres, ce n'est pas une question de timing : elle
n'est donc jamais rétrogradée (voir plus bas), et l'associer à une utilisation eager du
même module est signalé comme la contradiction que c'est.

### `load:client`

Le pendant de `load:never` : le composant n'existe que dans le navigateur. Le build serveur
n'importe pas son module : le serveur ne l'exécute pas, ne le rend pas et n'envoie rien à sa
place. Dans le navigateur, le module se charge dès que la page est hydratée, et le composant se
rend là où est la balise. Utilisez-le pour du code qui lit `window` ou `document` à l'import,
comme beaucoup de bibliothèques de cartes, de graphiques ou d'éditeurs, qui ferait sinon échouer
le rendu serveur.

```tsx
<PlacesMap load:client />
```

Pour un contenu d'attente pendant le chargement, placez-le dans `ClientOnly` : le serveur envoie
le fallback, qui reste jusqu'au rendu du composant.

```tsx
<ClientOnly fallback={<p>Chargement de la carte</p>}>
  <PlacesMap load:client />
</ClientOnly>
```

Comme `load:never`, il n'est jamais rétrogradé, et un usage du même module sans `load:` dans le
fichier est signalé : cet import ramènerait le module sur le serveur.

## La stratégie doit être statique

`load:` est lue à la compilation, car elle décide comment le module est émis. Une valeur
d'exécution ne peut pas y répondre : un trou `${...}` est donc rejeté plutôt qu'ignoré en
silence.

## Différer pour rien n'est pas gratuit

Si un module est déjà dans le chunk parent, parce qu'autre chose l'utilise en eager, le
différer ailleurs n'apporte rien et coûte une enveloppe, une promesse et un rendu
supplémentaire. Le compilateur le remarque et rétrograde ces références en eager.

La rétrogradation se fait par **module**, pas par nom de composant : `<Button>` en eager et
`<ButtonGroup load:visible>` depuis le même paquet signifient que le paquet est déjà
chargé, différer le second ne sert donc à rien.

## Le vérifier

Le rendu passe dans les deux cas : une assertion doit donc porter sur la sortie de build,
dans quel chunk chaque composant a atterri. `examples/load-strategies` dans le dépôt fait
exactement cela : il lance une vraie compilation et vérifie que les trois composants
différés sont dans leurs propres chunks et absents de l'entrée.
