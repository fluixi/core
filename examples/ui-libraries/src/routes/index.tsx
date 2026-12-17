import { Link } from '@fluixi/start/router';

export default function Home() {
  return (
    <section>
      <h1>UI libraries in a Fluixi app</h1>
      <p>
        Each page is a Fluixi page. The widgets on it come from React and Vue libraries, rendered on
        the server and hydrated, their state kept in Fluixi signals.
      </p>
      <ul>
        <li>
          <Link href="/react">React</Link>: Recharts, react-select, Radix UI Dialog and DropdownMenu
        </li>
        <li>
          <Link href="/vue">Vue</Link>: Headless UI Listbox and Dialog, vue-chartjs
        </li>
      </ul>
    </section>
  );
}
