import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Vocabulary } from '@/lib/organization/catalog';
import {
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  type DemandForecast,
  type Insight,
  type InsightSeverity
} from '@/lib/intelligence/engine';

const severityStyle: Record<InsightSeverity, string> = {
  critical: 'border-destructive/60 bg-destructive/5',
  warning: 'border-amber-500/50 bg-amber-500/5',
  info: ''
};
const badgeVariant: Record<InsightSeverity, 'destructive' | 'secondary' | 'outline'> = {
  critical: 'destructive',
  warning: 'secondary',
  info: 'outline'
};
const fmt = (value: number, digits = 0) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(value);

export function InsightList({ insights, vocabulary, compact = false }: { insights: Insight[]; vocabulary: Vocabulary; compact?: boolean }) {
  const categories = CATEGORY_LABELS(vocabulary);
  if (!insights.length) {
    return <p className='text-muted-foreground text-sm'>Aucune anomalie détectée sur les données récentes.</p>;
  }
  return (
    <div className={`af-stagger grid gap-3 ${compact ? 'lg:grid-cols-2' : 'xl:grid-cols-2'}`}>
      {insights.map((insight) => (
        <Card key={insight.key} className={`min-w-0 ${severityStyle[insight.severity]}`}>
          <CardHeader className='space-y-2'>
            <div className='flex flex-wrap items-center gap-2'>
              <Badge variant={badgeVariant[insight.severity]}>{SEVERITY_LABELS[insight.severity]}</Badge>
              <Badge variant='outline'>{categories[insight.category]}</Badge>
            </div>
            <CardTitle className='font-serif text-lg break-words'>{insight.title}</CardTitle>
            <CardDescription className='break-words'>{insight.detail}</CardDescription>
          </CardHeader>
          <CardContent className='space-y-2 text-sm'>
            <p className='break-words'>
              <span className='font-medium'>À faire : </span>
              {insight.recommendation}
            </p>
            {!compact && insight.href && (
              <Link href={insight.href} className='text-primary text-sm underline-offset-4 hover:underline'>
                Ouvrir le module concerné
              </Link>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function ForecastTable({ forecasts, vocabulary }: { forecasts: DemandForecast[]; vocabulary: Vocabulary }) {
  if (!forecasts.length) return null;
  return (
    <Card className='min-w-0'>
      <CardHeader>
        <CardTitle>Prévision de la demande (4 semaines)</CardTitle>
        <CardDescription>
          Calculée sur les livraisons des dernières semaines par lissage exponentiel (niveau + tendance). À confronter avec la connaissance du terrain : saison, promotions, nouveaux clients.
        </CardDescription>
      </CardHeader>
      <CardContent className='overflow-x-auto'>
        <Table className='min-w-max'>
          <TableHeader>
            <TableRow>
              <TableHead>{vocabulary.product}</TableHead>
              <TableHead>8 dernières semaines</TableHead>
              <TableHead>Prévision S+1 → S+4</TableHead>
              <TableHead>Tendance</TableHead>
              <TableHead>Stock actuel</TableHead>
              <TableHead>Couverture</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {forecasts.map((row) => (
              <TableRow key={row.productId}>
                <TableCell className='font-medium'>{row.productName}</TableCell>
                <TableCell className='tabular-nums'>{row.history.map((value) => fmt(value)).join(' · ')}</TableCell>
                <TableCell className='tabular-nums'>{row.forecast.map((value) => fmt(value)).join(' · ')} {row.unit}</TableCell>
                <TableCell>{row.trendPct === null ? '—' : `${row.trendPct > 0 ? '+' : ''}${fmt(row.trendPct * 100, 1)} %`}</TableCell>
                <TableCell className='tabular-nums'>{row.stock === null ? '—' : `${fmt(row.stock)} ${row.unit}`}</TableCell>
                <TableCell>{row.weeksOfCover === null ? '—' : `${fmt(row.weeksOfCover, 1)} sem.`}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
