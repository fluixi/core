import { Link, Outlet, Router, createMemoryHistory } from '@fluixi/start/router';
import { Suspense } from '@fluixi/core';
import { routes } from '@fluixi/core/routes';

function Layout() {
  return (
    <div class="app">
      <nav>
        <Link href="/">Home</Link>
        <Link href="/react">React libraries</Link>
        <Link href="/vue">Vue libraries</Link>
      </nav>
      <main>
        <Suspense fallback={<p>Loading</p>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}

const appRoutes = [{ path: '/', component: Layout, children: routes as any }];

export default function App(props?: { url?: string }) {
  return <Router routes={appRoutes} history={props?.url ? createMemoryHistory(props.url) : undefined} />;
}
