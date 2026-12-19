// The React components, wrapped once for Fluixi pages.
import { fromReact } from '@fluixi/react';
import { ActionsMenu as ReactActionsMenu } from '../react/actions-menu.js';
import { ConfirmDialog as ReactConfirmDialog } from '../react/confirm-dialog.js';
import { FruitSelect as ReactFruitSelect } from '../react/fruit-select.js';
import { SalesChart as ReactSalesChart } from '../react/sales-chart.js';

export type { DaySales } from '../react/sales-chart.js';
export type { FruitOption } from '../react/fruit-select.js';

export const SalesChart = fromReact(ReactSalesChart);
export const FruitSelect = fromReact(ReactFruitSelect);
export const ConfirmDialog = fromReact(ReactConfirmDialog);
export const ActionsMenu = fromReact(ReactActionsMenu);
