'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatMoney, type CurrencyKey } from '@/lib/organization/catalog';
import { computePayslip, type PayrollSettings } from '@/lib/payroll/compute';
import { submitOrQueue } from '@/lib/offline/client';

export type HrTab = 'employees' | 'time' | 'leaves' | 'payroll' | 'settings';
type Employee = {
  id: string;
  matricule: string;
  fullName: string;
  jobTitle: string;
  department: string;
  siteId: string | null;
  site: string;
  hireDate: string;
  contractType: string;
  baseSalary: number;
  allowances: number;
  nonTaxableAllowances: number;
  dependents: number;
  cnssNumber: string;
  phone: string;
  annualLeaveDays: number;
  active: boolean;
};
type Leave = { id: string; employee: string; kind: string; start: string; end: string; days: number; status: 'PENDING' | 'APPROVED' | 'REJECTED'; reason: string };
type Run = {
  id: string;
  period: string;
  status: 'DRAFT' | 'VALIDATED' | 'PAID';
  totalGross: number;
  totalNet: number;
  totalTax: number;
  totalEmployee: number;
  totalEmployer: number;
  payslips: { id: string; employee: string; matricule: string; gross: number; cnss: number; ipr: number; net: number; employer: number }[];
};
type Advance = { id: string; employee: string; amount: number; paidAt: string; deductPeriod: string; status: 'PENDING' | 'DEDUCTED' | 'CANCELLED'; reason: string };
type TimeStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE' | 'HOLIDAY';

const TAB_LABELS: Record<HrTab, string> = { employees: 'Personnel', time: 'Présences', leaves: 'Congés', payroll: 'Paie', settings: 'Paramètres de paie' };
const TIME: Record<TimeStatus, string> = { PRESENT: 'Présent', LATE: 'Retard', ABSENT: 'Absent', LEAVE: 'Congé', HOLIDAY: 'Férié' };
const RUN_STATUS = { DRAFT: ['Brouillon', 'text-muted-foreground'], VALIDATED: ['Validée', 'text-sky-600'], PAID: ['Payée', 'text-emerald-600'] } as const;
const LEAVE_STATUS = { PENDING: ['En attente', 'text-amber-600'], APPROVED: ['Accordé', 'text-emerald-600'], REJECTED: ['Refusé', 'text-destructive'] } as const;
const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-3 text-sm';

const blankEmployee = (): Omit<Employee, 'id' | 'site'> & { id?: string } => ({
  matricule: '',
  fullName: '',
  jobTitle: '',
  department: '',
  siteId: null,
  hireDate: new Date().toISOString().slice(0, 10),
  contractType: 'CDI',
  baseSalary: 0,
  allowances: 0,
  nonTaxableAllowances: 0,
  dependents: 0,
  cnssNumber: '',
  phone: '',
  annualLeaveDays: 12,
  active: true
});

/** Envoie l'action ; sans réseau elle est gardée et rejouée sans doublon. */
async function send(url: string, method: string, body: unknown) {
  const result = await submitOrQueue({ url, method: method as 'POST' | 'PATCH', body, label: 'RH : action', idempotencyKey: crypto.randomUUID() });
  if (result.status === 'queued') return { queued: true };
  if (!result.ok) throw new Error((result.json as { error?: string }).error ?? 'Opération refusée.');
  return result.json;
}

export function HrBoard({
  tabs,
  role,
  currency,
  date,
  sites,
  employees,
  time,
  leaves,
  runs,
  settings,
  advances
}: {
  tabs: HrTab[];
  role: string;
  currency: CurrencyKey;
  date: string;
  sites: { id: string; name: string }[];
  employees: Employee[];
  time: Record<string, { status: TimeStatus; hours: number | null; overtime: number }>;
  leaves: Leave[];
  runs: Run[];
  settings: PayrollSettings;
  advances: Advance[];
}) {
  const router = useRouter();
  const money = (n: number) => formatMoney(n, currency);
  const [tab, setTab] = useState<HrTab>(tabs[0]);
  const [draft, setDraft] = useState<ReturnType<typeof blankEmployee> | null>(null);
  const [day, setDay] = useState(date);
  const [marks, setMarks] = useState<Record<string, TimeStatus>>(() => Object.fromEntries(employees.filter((e) => e.active).map((e) => [e.id, time[e.id]?.status ?? 'PRESENT'])));
  const [overtime, setOvertime] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(time).filter(([, t]) => t.overtime > 0).map(([id, t]) => [id, String(t.overtime)])));
  const [advance, setAdvance] = useState({ employeeId: '', amount: '', deductPeriod: new Date().toISOString().slice(0, 7), reason: '' });
  const [leave, setLeave] = useState({ employeeId: '', kind: 'Congé annuel', startDate: '', endDate: '', reason: '' });
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [params, setParams] = useState(settings);
  const [sim, setSim] = useState({ baseSalary: '', allowances: '', nonTaxableAllowances: '', dependents: '0' });
  const simulated = Number(sim.baseSalary) > 0 ? computePayslip({ baseSalary: Number(sim.baseSalary), allowances: Number(sim.allowances) || 0, nonTaxableAllowances: Number(sim.nonTaxableAllowances) || 0, dependents: Number(sim.dependents) || 0, absenceDays: 0 }, params, Math.max(1, employees.filter((e) => e.active).length)) : null;
  const [openRun, setOpenRun] = useState<string | null>(runs[0]?.id ?? null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const canManage = role === 'DG' || role === 'MANAGER';
  const active = employees.filter((e) => e.active);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text: success });
      router.refresh();
      return true;
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const Feedback = () => (message ? <p className={`text-sm ${message.ok ? 'text-emerald-600' : 'text-destructive'}`}>{message.text}</p> : null);

  return (
    <div className='w-full min-w-0 space-y-4'>
      <div className='af-stagger grid grid-cols-2 gap-3 md:grid-cols-4'>
        {[
          ['Employés actifs', String(active.length)],
          ['Masse salariale de base', money(active.reduce((s, e) => s + e.baseSalary + e.allowances + e.nonTaxableAllowances, 0))],
          ['Congés en attente', String(leaves.filter((l) => l.status === 'PENDING').length)],
          ['Dernière paie', runs[0] ? `${runs[0].period} · ${RUN_STATUS[runs[0].status][0]}` : '—']
        ].map(([label, value]) => (
          <Card key={label} className='af-metric'>
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className='text-xl tabular-nums'>{value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      {tabs.length > 1 ? (
        <div className='bg-muted flex max-w-full gap-1 overflow-x-auto rounded-lg p-1 text-sm'>
          {tabs.map((key) => (
            <button key={key} type='button' onClick={() => { setTab(key); setMessage(null); }} className={`rounded-md px-3 py-1.5 whitespace-nowrap ${tab === key ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}>
              {TAB_LABELS[key]}
            </button>
          ))}
        </div>
      ) : null}

      {tab === 'employees' ? (
        <>
          {canManage ? (
            <div className='flex justify-end'>
              <Button onClick={() => { setMessage(null); setDraft(blankEmployee()); }}>
                <Icons.add className='size-4' /> Nouvel employé
              </Button>
            </div>
          ) : null}
          <Card className='af-rise overflow-hidden p-0'>
            <div className='overflow-x-auto'>
              <table className='w-full text-sm'>
                <thead className='bg-muted/50 text-muted-foreground text-left text-xs uppercase'>
                  <tr>
                    <th className='px-3 py-2 font-medium'>Matricule</th>
                    <th className='px-3 py-2 font-medium'>Nom</th>
                    <th className='hidden px-3 py-2 font-medium md:table-cell'>Poste</th>
                    <th className='hidden px-3 py-2 font-medium lg:table-cell'>Site</th>
                    <th className='px-3 py-2 text-right font-medium'>Salaire de base</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((e) => (
                    <tr key={e.id} className={`border-t ${canManage ? 'hover:bg-muted/40 cursor-pointer' : ''} ${e.active ? '' : 'opacity-50'}`} onClick={() => canManage && setDraft({ ...e })}>
                      <td className='px-3 py-2'>{e.matricule}</td>
                      <td className='px-3 py-2'>{e.fullName}</td>
                      <td className='text-muted-foreground hidden px-3 py-2 md:table-cell'>{e.jobTitle || '—'}</td>
                      <td className='text-muted-foreground hidden px-3 py-2 lg:table-cell'>{e.site || '—'}</td>
                      <td className='px-3 py-2 text-right tabular-nums'>{money(e.baseSalary)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {employees.length === 0 ? <p className='text-muted-foreground py-8 text-center text-sm'>Aucun employé. Ajoutez votre personnel pour suivre présences, congés et paie.</p> : null}
          </Card>
        </>
      ) : null}

      {tab === 'time' ? (
        <Card className='af-rise'>
          <CardHeader>
            <CardTitle>Pointage du jour</CardTitle>
            <CardDescription>Par défaut chacun est présent : marquez seulement les exceptions. Fonctionne hors ligne.</CardDescription>
          </CardHeader>
          <CardContent className='space-y-3'>
            <div className='flex items-end gap-2'>
              <Input type='date' className='w-44' value={day} onChange={(e) => setDay(e.target.value)} />
              <Button variant='outline' onClick={() => router.push(`?date=${day}`)}>
                Charger
              </Button>
            </div>
            <div className='divide-y rounded-lg border'>
              {active.map((e) => (
                <div key={e.id} className='flex flex-wrap items-center justify-between gap-2 px-3 py-2'>
                  <span className='text-sm'>{e.fullName}</span>
                  <div className='flex flex-wrap gap-1'>
                    {(Object.keys(TIME) as TimeStatus[]).map((status) => (
                      <button
                        key={status}
                        type='button'
                        onClick={() => setMarks({ ...marks, [e.id]: status })}
                        className={`rounded-md border px-2 py-1 text-xs ${marks[e.id] === status ? (status === 'ABSENT' ? 'border-destructive bg-destructive/10 text-destructive' : 'border-primary bg-primary/10 text-primary') : ''}`}
                      >
                        {TIME[status]}
                      </button>
                    ))}
                    <Input
                      type='number'
                      inputMode='decimal'
                      min='0'
                      max='16'
                      step='0.5'
                      placeholder='H. sup.'
                      aria-label={`Heures supplémentaires de ${e.fullName}`}
                      className='h-7 w-20 text-xs'
                      value={overtime[e.id] ?? ''}
                      onChange={(ev) => setOvertime({ ...overtime, [e.id]: ev.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
            <Feedback />
            <Button
              disabled={busy || !active.length}
              onClick={() =>
                run(async () => {
                  const result = await submitOrQueue({
                    url: '/api/hr/time',
                    method: 'POST',
                    label: `Pointage du ${day}`,
                    idempotencyKey: crypto.randomUUID(),
                    body: { date: day, records: active.map((e) => ({ employeeId: e.id, status: marks[e.id] ?? 'PRESENT', ...(Number(overtime[e.id]) > 0 ? { overtimeHours: Number(overtime[e.id]) } : {}) })) }
                  });
                  if (result.status === 'sent' && !result.ok) throw new Error((result.json as { error?: string }).error ?? 'Pointage refusé.');
                }, 'Pointage enregistré.')
              }
            >
              Enregistrer le pointage
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'leaves' ? (
        <div className='grid gap-4 lg:grid-cols-[22rem_1fr]'>
          <Card className='af-rise'>
            <CardHeader>
              <CardTitle>Nouvelle demande</CardTitle>
            </CardHeader>
            <CardContent className='grid gap-3'>
              <select className={selectClass} value={leave.employeeId} onChange={(e) => setLeave({ ...leave, employeeId: e.target.value })}>
                <option value=''>Employé…</option>
                {active.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
              <select className={selectClass} value={leave.kind} onChange={(e) => setLeave({ ...leave, kind: e.target.value })}>
                {['Congé annuel', 'Congé maladie', 'Congé de maternité', 'Congé de circonstance', 'Permission', 'Congé sans solde'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <div className='grid grid-cols-2 gap-2'>
                <Input type='date' value={leave.startDate} onChange={(e) => setLeave({ ...leave, startDate: e.target.value })} aria-label='Début' />
                <Input type='date' value={leave.endDate} onChange={(e) => setLeave({ ...leave, endDate: e.target.value })} aria-label='Fin' />
              </div>
              <Input placeholder='Motif (facultatif)' value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} />
              <Feedback />
              <Button
                disabled={busy || !leave.employeeId || !leave.startDate || !leave.endDate}
                onClick={async () => {
                  if (await run(() => send('/api/hr/leaves', 'POST', leave), 'Demande enregistrée.')) setLeave({ employeeId: '', kind: 'Congé annuel', startDate: '', endDate: '', reason: '' });
                }}
              >
                Enregistrer
              </Button>
            </CardContent>
          </Card>
          <div className='space-y-2'>
            {leaves.map((l) => (
              <Card key={l.id} className='af-metric'>
                <CardContent className='flex flex-wrap items-center justify-between gap-3 py-3 text-sm'>
                  <div>
                    <div className='font-medium'>{l.employee} · {l.kind}</div>
                    <div className='text-muted-foreground text-xs'>
                      Du {new Intl.DateTimeFormat('fr-FR').format(new Date(l.start))} au {new Intl.DateTimeFormat('fr-FR').format(new Date(l.end))} · {l.days} j{l.reason ? ` · ${l.reason}` : ''}
                    </div>
                  </div>
                  {l.status === 'PENDING' && canManage ? (
                    <div className='flex gap-2'>
                      <Button size='sm' variant='outline' disabled={busy} onClick={() => run(() => send(`/api/hr/leaves/${l.id}`, 'PATCH', { decision: 'REJECTED' }), 'Demande refusée.')}>
                        Refuser
                      </Button>
                      <Button size='sm' disabled={busy} onClick={() => run(() => send(`/api/hr/leaves/${l.id}`, 'PATCH', { decision: 'APPROVED' }), 'Congé accordé.')}>
                        Accorder
                      </Button>
                    </div>
                  ) : (
                    <span className={LEAVE_STATUS[l.status][1]}>{LEAVE_STATUS[l.status][0]}</span>
                  )}
                </CardContent>
              </Card>
            ))}
            {leaves.length === 0 ? <p className='text-muted-foreground text-sm'>Aucune demande de congé.</p> : null}
          </div>
        </div>
      ) : null}

      {tab === 'payroll' ? (
        <div className='space-y-3'>
          {!settings.validatedBy ? (
            <div className='rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200'>
              Les paramètres de paie (CNSS, IPR, INPP, ONEM) n’ont pas encore été validés par votre comptable. Faites-les vérifier dans « Paramètres de paie » avant de payer des salaires.
            </div>
          ) : null}
          <Card className='af-rise'>
            <CardContent className='flex flex-wrap items-end gap-2 pt-6'>
              <div className='space-y-1'>
                <Label htmlFor='payroll-period'>Mois</Label>
                <Input id='payroll-period' type='month' value={period} onChange={(e) => setPeriod(e.target.value)} />
              </div>
              <Button disabled={busy} onClick={() => run(() => send('/api/hr/payroll', 'POST', { period }), `Paie ${period} calculée.`)}>
                Calculer la paie
              </Button>
              <p className='text-muted-foreground text-xs'>Absences, heures supplémentaires et avances du mois sont pris en compte automatiquement. Recalculez tant que la paie est en brouillon.</p>
            </CardContent>
          </Card>
          <Card className='af-rise'>
            <CardHeader>
              <CardTitle className='text-base'>Avances sur salaire</CardTitle>
              <CardDescription>Versées aujourd’hui en caisse, retenues sur la paie du mois choisi.</CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              <div className='grid gap-2 sm:grid-cols-[1fr_9rem_10rem_1fr_auto]'>
                <select className={selectClass} value={advance.employeeId} onChange={(e) => setAdvance({ ...advance, employeeId: e.target.value })} aria-label='Employé'>
                  <option value=''>Employé…</option>
                  {active.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
                <Input type='number' inputMode='decimal' min='0' step='any' placeholder='Montant' value={advance.amount} onChange={(e) => setAdvance({ ...advance, amount: e.target.value })} />
                <Input type='month' value={advance.deductPeriod} onChange={(e) => setAdvance({ ...advance, deductPeriod: e.target.value })} aria-label='Mois de retenue' />
                <Input placeholder='Motif' value={advance.reason} onChange={(e) => setAdvance({ ...advance, reason: e.target.value })} />
                <Button
                  disabled={busy || !advance.employeeId || !(Number(advance.amount) > 0)}
                  onClick={async () => {
                    if (await run(() => send('/api/hr/advances', 'POST', { ...advance, amount: Number(advance.amount) }), 'Avance enregistrée.'))
                      setAdvance({ ...advance, employeeId: '', amount: '', reason: '' });
                  }}
                >
                  Verser
                </Button>
              </div>
              {advances.length ? (
                <div className='divide-y rounded-lg border text-sm'>
                  {advances.map((a) => (
                    <div key={a.id} className='flex flex-wrap items-center justify-between gap-2 px-3 py-1.5'>
                      <span>
                        {a.employee} · {money(a.amount)}
                        <span className='text-muted-foreground'> · retenue {a.deductPeriod}{a.reason ? ` · ${a.reason}` : ''}</span>
                      </span>
                      {a.status === 'PENDING' ? (
                        <button
                          type='button'
                          className='text-destructive text-xs underline'
                          disabled={busy}
                          onClick={() => window.confirm('Annuler cette avance ?') && run(() => fetch(`/api/hr/advances/${a.id}`, { method: 'DELETE' }).then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Annulation refusée.'); }), 'Avance annulée.')}
                        >
                          Annuler
                        </button>
                      ) : (
                        <span className='text-xs text-emerald-600'>Retenue</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
          <Feedback />
          {runs.map((r) => (
            <Card key={r.id} className='af-metric'>
              <CardHeader className='cursor-pointer' onClick={() => setOpenRun(openRun === r.id ? null : r.id)}>
                <CardTitle className='flex flex-wrap items-center justify-between gap-2 text-base'>
                  <span>Paie {r.period}</span>
                  <span className={`text-sm ${RUN_STATUS[r.status][1]}`}>{RUN_STATUS[r.status][0]}</span>
                </CardTitle>
                <CardDescription>
                  Brut {money(r.totalGross)} · Net {money(r.totalNet)} · IPR {money(r.totalTax)} · CNSS salariés {money(r.totalEmployee)} · Charges patronales {money(r.totalEmployer)}
                </CardDescription>
              </CardHeader>
              {openRun === r.id ? (
                <CardContent className='space-y-3'>
                  <div className='overflow-x-auto rounded-lg border'>
                    <table className='w-full text-sm'>
                      <thead className='bg-muted/50 text-muted-foreground text-left text-xs uppercase'>
                        <tr>
                          <th className='px-3 py-2 font-medium'>Employé</th>
                          <th className='px-3 py-2 text-right font-medium'>Brut</th>
                          <th className='px-3 py-2 text-right font-medium'>CNSS</th>
                          <th className='px-3 py-2 text-right font-medium'>IPR</th>
                          <th className='px-3 py-2 text-right font-medium'>Net</th>
                          <th className='px-3 py-2' />
                        </tr>
                      </thead>
                      <tbody>
                        {r.payslips.map((p) => (
                          <tr key={p.id} className='border-t'>
                            <td className='px-3 py-1.5'>{p.employee} <span className='text-muted-foreground text-xs'>{p.matricule}</span></td>
                            <td className='px-3 py-1.5 text-right tabular-nums'>{money(p.gross)}</td>
                            <td className='px-3 py-1.5 text-right tabular-nums'>{money(p.cnss)}</td>
                            <td className='px-3 py-1.5 text-right tabular-nums'>{money(p.ipr)}</td>
                            <td className='px-3 py-1.5 text-right font-medium tabular-nums'>{money(p.net)}</td>
                            <td className='px-3 py-1.5 text-right'>
                              <a className='text-primary text-xs underline' href={`/print/payslip/${p.id}`} target='_blank' rel='noopener'>
                                Bulletin
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {r.status !== 'DRAFT' ? (
                    <div className='flex flex-wrap gap-3 text-sm'>
                      <span className='text-muted-foreground'>Déclarations :</span>
                      {(
                        [
                          ['cnss', 'CNSS'],
                          ['ipr', 'IPR'],
                          ['inpp', 'INPP / ONEM']
                        ] as const
                      ).map(([kind, label]) => (
                        <a key={kind} className='text-primary underline' href={`/print/declaration/${r.id}?kind=${kind}`} target='_blank' rel='noopener'>
                          {label}
                        </a>
                      ))}
                    </div>
                  ) : null}
                  <div className='flex flex-wrap gap-2'>
                    {r.status === 'DRAFT' ? (
                      <Button disabled={busy} onClick={() => run(() => send(`/api/hr/payroll/${r.id}`, 'PATCH', { action: 'validate' }), 'Paie validée et comptabilisée.')}>
                        Valider la paie
                      </Button>
                    ) : null}
                    {r.status === 'VALIDATED' ? (
                      <>
                        <Button disabled={busy} onClick={() => run(() => send(`/api/hr/payroll/${r.id}`, 'PATCH', { action: 'pay' }), 'Paie marquée comme payée.')}>
                          Marquer comme payée
                        </Button>
                        {role === 'DG' ? (
                          <Button variant='outline' disabled={busy} onClick={() => run(() => send(`/api/hr/payroll/${r.id}`, 'PATCH', { action: 'reopen' }), 'Paie rouverte.')}>
                            Rouvrir
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </CardContent>
              ) : null}
            </Card>
          ))}
        </div>
      ) : null}

      {tab === 'settings' ? (
        <Card className='af-rise max-w-3xl'>
          <CardHeader>
            <CardTitle>Paramètres de paie</CardTitle>
            <CardDescription>Valeurs par défaut de la législation RDC (CNSS, IPR, INPP, ONEM). Faites-les vérifier par votre conseiller : la réglementation évolue.</CardDescription>
          </CardHeader>
          <CardContent className='grid gap-4'>
            <div className='grid gap-3 sm:grid-cols-3'>
              {(
                [
                  ['cnssEmployeeRate', 'CNSS salarié (%)'],
                  ['cnssEmployerRate', 'CNSS employeur (%)'],
                  ['onemRate', 'ONEM (%)'],
                  ['iprCapRate', 'Plafond IPR (% du revenu)'],
                  ['iprDependentReduction', 'Réduction IPR par personne à charge (%)'],
                  ['iprMaxDependents', 'Personnes à charge retenues (max.)'],
                  ['cdfPerUnit', 'Francs congolais pour 1 unité de la devise de paie'],
                  ['workingDays', 'Jours ouvrables par mois'],
                  ['monthlyHours', 'Heures normales par mois'],
                  ['overtimeRate', 'Majoration des heures supplémentaires (%)']
                ] as const
              ).map(([key, label]) => (
                <div key={key} className='space-y-1.5'>
                  <Label htmlFor={`pay-${key}`}>{label}</Label>
                  <Input id={`pay-${key}`} type='number' step='any' value={params[key]} onChange={(e) => setParams({ ...params, [key]: Number(e.target.value) })} />
                </div>
              ))}
              <div className='space-y-1.5'>
                <Label htmlFor='pay-inpp'>INPP (%)</Label>
                <Input id='pay-inpp' type='number' step='any' placeholder='Automatique (3/2/1 %)' value={params.inppRate ?? ''} onChange={(e) => setParams({ ...params, inppRate: e.target.value === '' ? null : Number(e.target.value) })} />
              </div>
            </div>
            <div className='space-y-2'>
              <Label>Barème annuel de l’IPR (francs congolais)</Label>
              {params.iprBrackets.map(([ceiling, rate], index) => (
                <div key={index} className='grid grid-cols-[1fr_7rem] gap-2'>
                  <Input
                    type='number'
                    placeholder='Au-delà'
                    value={ceiling ?? ''}
                    onChange={(e) => setParams({ ...params, iprBrackets: params.iprBrackets.map((b, i) => (i === index ? ([e.target.value === '' ? null : Number(e.target.value), b[1]] as [number | null, number]) : b)) })}
                  />
                  <Input type='number' step='any' value={rate} onChange={(e) => setParams({ ...params, iprBrackets: params.iprBrackets.map((b, i) => (i === index ? ([b[0], Number(e.target.value)] as [number | null, number]) : b)) })} aria-label='Taux %' />
                </div>
              ))}
            </div>
            <div className='space-y-2 rounded-lg border p-3'>
              <Label>Simulateur de bulletin (pour vérification par le comptable)</Label>
              <div className='grid gap-2 sm:grid-cols-4'>
                <Input type='number' placeholder='Salaire de base' value={sim.baseSalary} onChange={(e) => setSim({ ...sim, baseSalary: e.target.value })} />
                <Input type='number' placeholder='Primes imposables' value={sim.allowances} onChange={(e) => setSim({ ...sim, allowances: e.target.value })} />
                <Input type='number' placeholder='Indemnités non imposables' value={sim.nonTaxableAllowances} onChange={(e) => setSim({ ...sim, nonTaxableAllowances: e.target.value })} />
                <Input type='number' placeholder='Personnes à charge' value={sim.dependents} onChange={(e) => setSim({ ...sim, dependents: e.target.value })} />
              </div>
              {simulated ? (
                <div className='grid gap-1 text-sm tabular-nums sm:grid-cols-2'>
                  <span>Brut : {money(simulated.gross)}</span>
                  <span>CNSS salarié : {money(simulated.cnssEmployee)}</span>
                  <span>Revenu imposable : {money(simulated.taxable)}</span>
                  <span>IPR : {money(simulated.ipr)}</span>
                  <span className='font-semibold'>Net à payer : {money(simulated.net)}</span>
                  <span>Charges patronales : {money(simulated.employerCharges)} (CNSS {money(simulated.details.cnssEmployer)}, INPP {money(simulated.details.inpp)}, ONEM {money(simulated.details.onem)})</span>
                </div>
              ) : null}
            </div>
            <div className='grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end'>
              <div className='space-y-1.5'>
                <Label htmlFor='pay-validated'>Paramètres vérifiés par (comptable)</Label>
                <Input id='pay-validated' placeholder='Nom du comptable ou du cabinet' value={params.validatedBy ?? ''} onChange={(e) => setParams({ ...params, validatedBy: e.target.value, validatedAt: e.target.value ? new Date().toISOString().slice(0, 10) : undefined })} />
              </div>
              {params.validatedAt ? <span className='text-muted-foreground text-xs'>Validé le {params.validatedAt}</span> : null}
            </div>
            <Feedback />
            <div>
              <Button disabled={busy || role !== 'DG'} onClick={() => run(() => send('/api/hr/settings', 'PATCH', params), 'Paramètres enregistrés.')}>
                Enregistrer les paramètres
              </Button>
              {role !== 'DG' ? <p className='text-muted-foreground mt-1 text-xs'>Seul le DG modifie ces paramètres.</p> : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Sheet open={draft !== null} onOpenChange={(next) => !next && setDraft(null)}>
        <SheetContent side='right' className='w-full overflow-y-auto sm:max-w-xl'>
          <SheetHeader>
            <SheetTitle>{draft?.id ? draft.fullName : 'Nouvel employé'}</SheetTitle>
            <SheetDescription>Montants mensuels, dans la devise de l’entreprise.</SheetDescription>
          </SheetHeader>
          {draft ? (
            <div className='grid gap-3 px-4 sm:grid-cols-2'>
              {(
                [
                  ['matricule', 'Matricule', 'text'],
                  ['fullName', 'Nom complet', 'text'],
                  ['jobTitle', 'Poste', 'text'],
                  ['department', 'Service', 'text'],
                  ['hireDate', 'Date d’embauche', 'date'],
                  ['cnssNumber', 'N° CNSS', 'text'],
                  ['phone', 'Téléphone', 'tel'],
                  ['baseSalary', 'Salaire de base', 'number'],
                  ['allowances', 'Primes imposables', 'number'],
                  ['nonTaxableAllowances', 'Indemnités non imposables', 'number'],
                  ['dependents', 'Personnes à charge', 'number'],
                  ['annualLeaveDays', 'Jours de congé par an', 'number']
                ] as const
              ).map(([key, label, type]) => (
                <div key={key} className='space-y-1.5'>
                  <Label htmlFor={`emp-${key}`}>{label}</Label>
                  <Input
                    id={`emp-${key}`}
                    type={type}
                    step={type === 'number' ? 'any' : undefined}
                    value={String(draft[key] ?? '')}
                    onChange={(e) => setDraft({ ...draft, [key]: type === 'number' ? Number(e.target.value) : e.target.value })}
                  />
                </div>
              ))}
              <div className='space-y-1.5'>
                <Label htmlFor='emp-contract'>Contrat</Label>
                <select id='emp-contract' className={selectClass} value={draft.contractType} onChange={(e) => setDraft({ ...draft, contractType: e.target.value })}>
                  {['CDI', 'CDD', 'Journalier', 'Stage', 'Consultant'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              {sites.length ? (
                <div className='space-y-1.5'>
                  <Label htmlFor='emp-site'>Site</Label>
                  <select id='emp-site' className={selectClass} value={draft.siteId ?? ''} onChange={(e) => setDraft({ ...draft, siteId: e.target.value || null })}>
                    <option value=''>—</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {draft.id ? (
                <label className='flex items-center gap-2 text-sm sm:col-span-2'>
                  <input type='checkbox' className='accent-primary size-4' checked={!draft.active} onChange={(e) => setDraft({ ...draft, active: !e.target.checked })} />
                  A quitté l’entreprise (exclu de la paie)
                </label>
              ) : null}
              <div className='sm:col-span-2'>
                <Feedback />
              </div>
            </div>
          ) : null}
          <SheetFooter>
            <Button
              disabled={busy}
              onClick={async () => {
                if (!draft) return;
                const { id, ...body } = draft;
                if (await run(() => (id ? send(`/api/hr/employees/${id}`, 'PATCH', body) : send('/api/hr/employees', 'POST', body)), 'Fiche enregistrée.')) setDraft(null);
              }}
            >
              Enregistrer
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
