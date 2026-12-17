import { renderRequestAsync } from '@fluixi/server';
import App from './app.js';

export function render(url: string): Promise<string> {
  return renderRequestAsync(App, { url });
}
