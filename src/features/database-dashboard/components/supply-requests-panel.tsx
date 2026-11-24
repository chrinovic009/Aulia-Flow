'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Vocabulary } from '@/lib/organization/catalog';

export interface SupplyRequestRow {
  id: string;
  material: string;
  unit: string;
  quantity: string;
  availableQuantity: string;
  requestedBy: string;
  requestedAt: string;
  status: string;
  note: string;
  resolutionNote: string;
}

interface SupplyRequestsPanelProps {
  requests: SupplyRequestRow[];
  canManage: boolean;
  vocabulary: Vocabulary;
}

const statusLabels: Record<string, string> = {
  PENDING: 'En attente',
  DELIVERED: 'Livré',
  REJECTED: 'Refusé'
};

export function SupplyRequestsPanel({ requests, canManage, vocabulary: t }: SupplyRequestsPanelProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function decide(id: string, decision: 'FULFILL' | 'REJECT') {
    const prompt = decision === 'FULFILL'
      ? `Confirmer la remise de cette quantité à l’équipe ${t.operationsTeam.toLowerCase()} ? Le stock sera décrémenté.`
      : 'Confirmer le refus de cette demande ?';
    if (!window.confirm(prompt)) return;

    setBusyId(id);
    setError('');
    try {
      const response = await fetch(`/api/depot/supply-requests/${id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision })
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Le traitement de la demande a échoué.');
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le traitement de la demande a échoué.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{`Demandes de réapprovisionnement — ${t.materials.toLowerCase()}`}</CardTitle>
        <CardDescription>
          {canManage
            ? 'Vérifiez le stock avant de remettre les quantités. La remise décrémente le stock.'
            : `Suivi des demandes de l’équipe ${t.operationsTeam.toLowerCase()} et de leur traitement (${t.depot.toLowerCase()}).`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error && <p role='alert' className='mb-4 text-sm text-destructive'>{error}</p>}
        <div className='overflow-x-auto'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.material}</TableHead>
                <TableHead>Demandé</TableHead>
                <TableHead>Stock disponible</TableHead>
                <TableHead>Demandé par</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>État</TableHead>
                <TableHead>Note</TableHead>
                {canManage && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((request) => (
                <TableRow key={request.id}>
                  <TableCell>{request.material}</TableCell>
                  <TableCell>{request.quantity} {request.unit}</TableCell>
                  <TableCell>{request.availableQuantity} {request.unit}</TableCell>
                  <TableCell>{request.requestedBy}</TableCell>
                  <TableCell>{request.requestedAt}</TableCell>
                  <TableCell>{statusLabels[request.status] ?? request.status}</TableCell>
                  <TableCell>{request.resolutionNote || request.note || '—'}</TableCell>
                  {canManage && (
                    <TableCell>
                      {request.status === 'PENDING' ? (
                        <div className='flex flex-wrap gap-2'>
                          <Button type='button' size='sm' disabled={busyId !== null} onClick={() => decide(request.id, 'FULFILL')}>
                            {busyId === request.id ? 'Traitement…' : 'Livrer'}
                          </Button>
                          <Button type='button' size='sm' variant='outline' disabled={busyId !== null} onClick={() => decide(request.id, 'REJECT')}>
                            Refuser
                          </Button>
                        </div>
                      ) : '—'}
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {requests.length === 0 && (
                <TableRow>
                  <TableCell colSpan={canManage ? 8 : 7} className='py-6 text-center text-muted-foreground'>
                    Aucune demande enregistrée.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
