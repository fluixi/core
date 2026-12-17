/** @jsxImportSource react */
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

export interface DaySales {
  day: string;
  sales: number;
}

/** Recharts: redrawn by React from the points Fluixi passes. */
export function SalesChart(props: { points: DaySales[] }) {
  return (
    <LineChart width={560} height={240} data={props.points}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="day" />
      <YAxis />
      <Tooltip />
      <Line type="monotone" dataKey="sales" stroke="#2563eb" isAnimationActive={false} />
    </LineChart>
  );
}
