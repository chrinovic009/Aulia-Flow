import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Icons } from '@/components/icons';
import { AreaGraph } from './area-graph';
import { BarGraph } from './bar-graph';
import { PieGraph } from './pie-graph';
import { RecentSales } from './recent-sales';

const indicators = [
  { label: "Chiffre d'affaires du jour", value: '4 860 000 FC', trend: '+8,4 %', note: 'vs journée précédente' },
  { label: "Volume d'eau produit", value: '31 085 L', trend: '18 420 unités', note: 'tous formats confondus' },
  { label: "Volume d'eau vendu", value: '26 400 L', trend: '85 %', note: 'du volume produit estimé' },
  { label: 'Trésorerie disponible', value: '28 450 000 FC', trend: 'À jour', note: 'solde consolidé estimatif' }
];

export default function OverViewPage() {
  return (
    <PageContainer pageTitle='Cockpit global' pageDescription="Vue consolidée de l'activité de l'usine · Données fictives de démonstration">
      <div className='flex flex-1 flex-col gap-4'>
        <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4'>
          {indicators.map((item) => (
            <Card key={item.label} className='@container/card'>
              <CardHeader>
                <CardDescription>{item.label}</CardDescription>
                <CardTitle className='text-2xl font-semibold tabular-nums @[250px]/card:text-3xl'>{item.value}</CardTitle>
                <CardAction><Badge variant='outline'><Icons.trendingUp />{item.trend}</Badge></CardAction>
              </CardHeader>
              <CardFooter className='flex-col items-start gap-1.5 text-sm'>
                <div className='font-medium'>{item.note}</div>
                <div className='text-muted-foreground'>Données de démonstration</div>
              </CardFooter>
            </Card>
          ))}
        </div>
        <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-7'>
          <div className='col-span-4'><AreaGraph /></div>
          <div className='col-span-4 md:col-span-3'><RecentSales /></div>
          <div className='col-span-4'><BarGraph /></div>
          <div className='col-span-4 min-h-0 md:col-span-3'><PieGraph /></div>
        </div>
      </div>
    </PageContainer>
  );
}
