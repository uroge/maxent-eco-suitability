'use client';

import { ResponsiveContainer } from 'recharts';
import type { ReactElement } from 'react';

type ResultChartProps = { children: ReactElement };

// Recharts warns about its default -1 size before the container is first measured.
const initialDimension = { width: 1, height: 1 };

export const ResultChart: React.FC<ResultChartProps> = ({ children }) => (
  <ResponsiveContainer width="100%" height="100%" initialDimension={initialDimension}>
    {children}
  </ResponsiveContainer>
);
