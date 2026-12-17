import { fromReact } from '@fluixi/react';
import { Card as ReactCard } from './react/card';

const Card = fromReact(ReactCard);

export function App() {
  return (
    <main>
      <Card title="hello" />
    </main>
  );
}
