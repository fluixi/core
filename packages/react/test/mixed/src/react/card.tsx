import { useState } from 'react';

export function Card(props: { title: string }) {
  const [open, setOpen] = useState(false);
  return <button onClick={() => setOpen(!open)}>{props.title}</button>;
}
