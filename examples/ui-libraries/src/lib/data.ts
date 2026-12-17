import type { DaySales, FruitOption } from './react.js';

export const FRUITS = ['Apple', 'Banana', 'Cherry', 'Mango'] as const;

export const FRUIT_OPTIONS: FruitOption[] = FRUITS.map((fruit) => ({ value: fruit.toLowerCase(), label: fruit }));

/** Sales for day `n`, the same on the server and in the browser. */
export const salesFor = (n: number): DaySales => ({ day: `Day ${n}`, sales: ((n * 37) % 90) + 10 });

export const MENU_ACTIONS = ['Rename', 'Duplicate', 'Archive'];
