// The React components, wrapped once for Fluixi pages.
import { fromReact } from '@fluixi/react';
import { ActionsMenu as ReactActionsMenu } from '../react/actions-menu.js';
import { ConfirmDialog as ReactConfirmDialog } from '../react/confirm-dialog.js';
import { FruitSelect as ReactFruitSelect } from '../react/fruit-select.js';
import { SalesChart as ReactSalesChart } from '../react/sales-chart.js';

export type { DaySales } from '../react/sales-chart.js';
export type { FruitOption } from '../react/fruit-select.js';

// The chart only shows data: it hydrates once it scrolls into view.
export const SalesChart = fromReact(ReactSalesChart, { hydrate: 'visible' });
// The controls hydrate as soon as the page runs, so a click right after load works.
export const FruitSelect = fromReact(ReactFruitSelect, { hydrate: 'load' });
export const ConfirmDialog = fromReact(ReactConfirmDialog, { hydrate: 'load' });
export const ActionsMenu = fromReact(ReactActionsMenu, { hydrate: 'load' });
