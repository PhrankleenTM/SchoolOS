import { useQuery } from '@tanstack/react-query';
import { HeartPulse, ShieldCheck, Stethoscope } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type Response = {
  child: { name: string };
  behaviour: {
    incidents: number;
    points: number;
    recent: {
      id: string;
      type: string;
      category: string | null;
      points: number | null;
      occurredAt: string;
    }[];
  };
  health: {
    medicalAlert: string | null;
    allergies: string | null;
    bloodGroup: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    activeMedications: { id: string; name: string; dosage: string | null; frequency: string | null }[];
    recentVisits: { id: string; visitedAt: string; complaint: string; treatment: string | null }[];
  };
  supportPlans: {
    id: string;
    title: string;
    category: string | null;
    accommodations: string | null;
    reviewDate: string | null;
    status: string;
  }[];
  counselling: { sessions: number; latestAt: string | null };
};

const day = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : '-';

export function PortalWellbeingPage() {
  const { studentId, activeChild } = usePortalContext();
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-wellbeing', studentId],
    queryFn: () =>
      apiFetch<Response>(`/api/support/me${studentId ? `?studentId=${studentId}` : ''}`),
    enabled: Boolean(studentId),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col gap-4">
        <PortalBack />
        <h1 className="font-heading text-xl font-semibold">Wellbeing</h1>
        <p className="text-sm text-muted-foreground">
          This summary is not available for this account.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf ? 'My wellbeing' : `${activeChild?.name ?? 'Student'} -- wellbeing`}
      </h1>

      {data.health.medicalAlert ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"
        >
          <strong className="text-destructive">Medical alert: </strong>
          {data.health.medicalAlert}
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Behaviour
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <p>
            {data.behaviour.incidents} record{data.behaviour.incidents === 1 ? '' : 's'} ·{' '}
            {data.behaviour.points} point{data.behaviour.points === 1 ? '' : 's'}
          </p>
          {data.behaviour.recent.length > 0 ? (
            <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
              {data.behaviour.recent.map((row) => (
                <li key={row.id}>
                  {day(row.occurredAt)} · {row.category ?? row.type}
                  {row.points ? ` · ${row.points} pts` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">No behaviour records.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Stethoscope className="size-4" aria-hidden="true" />
            Health
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <p>
            <span className="text-muted-foreground">Blood group: </span>
            {data.health.bloodGroup ?? '-'}
          </p>
          <p>
            <span className="text-muted-foreground">Allergies: </span>
            {data.health.allergies ?? '-'}
          </p>
          <p>
            <span className="text-muted-foreground">Emergency contact: </span>
            {[data.health.emergencyContactName, data.health.emergencyContactPhone]
              .filter(Boolean)
              .join(' · ') || '-'}
          </p>
          <div>
            <p className="text-muted-foreground">Active medication</p>
            {data.health.activeMedications.length === 0 ? (
              <p className="text-xs text-muted-foreground">None recorded.</p>
            ) : (
              <ul className="text-xs text-muted-foreground">
                {data.health.activeMedications.map((row) => (
                  <li key={row.id}>
                    {row.name}
                    {row.dosage ? ` · ${row.dosage}` : ''}
                    {row.frequency ? ` · ${row.frequency}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {data.health.recentVisits.length > 0 ? (
            <div>
              <p className="text-muted-foreground">Recent clinic visits</p>
              <ul className="text-xs text-muted-foreground">
                {data.health.recentVisits.map((row) => (
                  <li key={row.id}>
                    {day(row.visitedAt)} · {row.complaint}
                    {row.treatment ? ` · ${row.treatment}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <HeartPulse className="size-4" aria-hidden="true" />
            Support plans
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          {data.supportPlans.length === 0 ? (
            <p className="text-xs text-muted-foreground">No open support plan.</p>
          ) : (
            data.supportPlans.map((plan) => (
              <div key={plan.id} className="rounded-md border border-border p-3">
                <p className="font-medium">{plan.title}</p>
                <p className="text-xs capitalize text-muted-foreground">
                  {plan.category ?? 'General'} · {plan.status}
                  {plan.reviewDate ? ` · review ${day(plan.reviewDate)}` : ''}
                </p>
                {plan.accommodations ? (
                  <p className="mt-1 text-xs text-muted-foreground">{plan.accommodations}</p>
                ) : null}
              </div>
            ))
          )}
          <p className="text-xs text-muted-foreground">
            Counselling: {data.counselling.sessions} session
            {data.counselling.sessions === 1 ? '' : 's'}
            {data.counselling.latestAt ? `, latest ${day(data.counselling.latestAt)}` : ''}. Session
            notes stay private with the school counsellor.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
