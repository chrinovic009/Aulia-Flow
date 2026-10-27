'use client';

import { LabelList, Pie, PieChart } from 'recharts';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent
} from '@/components/ui/chart';
import { Badge } from '@/components/ui/badge';
import { Icons } from '@/components/icons';

const chartData = [
  { browser: 'bouteille-1-5l', visitors: 6800, fill: 'var(--color-chrome)' },
  { browser: 'bouteille-600ml', visitors: 5200, fill: 'var(--color-safari)' },
  { browser: 'bouteille-350ml', visitors: 3900, fill: 'var(--color-firefox)' },
  { browser: 'recharge', visitors: 1700, fill: 'var(--color-edge)' },
  { browser: 'bidon-20l', visitors: 820, fill: 'var(--color-other)' }
];

const chartConfig = {
  visitors: {
    label: 'Unités produites'
  },
  chrome: {
    label: 'Bouteille 1,5 L',
    color: 'var(--chart-1)'
  },
  safari: {
    label: 'Bouteille 600 ml',
    color: 'var(--chart-2)'
  },
  firefox: {
    label: 'Bouteille 350 ml',
    color: 'var(--chart-3)'
  },
  edge: {
    label: 'Recharge',
    color: 'var(--chart-4)'
  },
  other: {
    label: 'Bidon 20 L',
    color: 'var(--chart-5)'
  }
} satisfies ChartConfig;

export function PieGraph() {
  return (
    <Card className='flex h-full flex-col'>
      <CardHeader className='items-center pb-0'>
        <CardTitle>
          Répartition de la production
          <Badge variant='outline'>
            <Icons.trendingUp />
            5 formats
          </Badge>
        </CardTitle>
      <CardDescription>Volume par format · données de démonstration</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-1 items-center justify-center pb-0'>
        <ChartContainer
          config={chartConfig}
          className='[&_.recharts-text]:fill-background mx-auto aspect-square max-h-[300px] min-h-[250px]'
        >
          <PieChart>
            <ChartTooltip content={<ChartTooltipContent nameKey='visitors' hideLabel />} />
            <Pie
              data={chartData}
              innerRadius={30}
              dataKey='visitors'
              radius={10}
              cornerRadius={8}
              paddingAngle={4}
            >
              <LabelList
                dataKey='visitors'
                stroke='none'
                fontSize={12}
                fontWeight={500}
                fill='currentColor'
                formatter={(value) => String(value ?? '')}
              />
            </Pie>
          </PieChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
