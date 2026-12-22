import { useMutation, useQuery } from '@tanstack/react-query';
import { BookOpen, Bus, CalendarCheck, CalendarClock, Check, ClipboardCheck, ClipboardList, Clock, FileText, HeartPulse, MessageSquare, Receipt } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { apiFetch } from '../../lib/api';
import { useLanguage, type MessageKey } from '../../lib/i18n';
import { childClass, usePortalContext } from '../../lib/portal';
import { useSession } from '../../lib/session';

type AvailableExam = {
  id: string;
  title: string;
  subjectName: string;
  durationMinutes: number;
  status: string;
  attempts: number;
  maxAttempts: number;
  activeAttemptId: string | null;
};

const quickLinks: { to: string; label: MessageKey; icon: typeof Bus }[] = [
  { to: '/portal/attendance', label: 'nav.attendance', icon: CalendarCheck },
  { to: '/portal/timetable', label: 'nav.timetable', icon: Clock },
  { to: '/portal/results', label: 'nav.results', icon: FileText },
  { to: '/portal/fees', label: 'nav.fees', icon: Receipt },
  { to: '/portal/services', label: 'nav.services', icon: Bus },
  { to: '/portal/wellbeing', label: 'nav.wellbeing', icon: HeartPulse },
  { to: '/portal/consent', label: 'nav.forms', icon: ClipboardCheck },
  { to: '/portal/surveys', label: 'nav.surveys', icon: ClipboardList },
  { to: '/portal/conferences', label: 'nav.conferences', icon: CalendarClock },
  { to: '/portal/materials', label: 'nav.materials', icon: BookOpen },
  { to: '/portal/discussions', label: 'nav.discussions', icon: MessageSquare },
  { to: '/portal/quizzes', label: 'nav.quizzes', icon: ClipboardCheck },
];

export function PortalHome() {
  const { data: session } = useSession();
  const { t } = useLanguage();
  const { activeChild } = usePortalContext();
  const navigate = useNavigate();
  const isStudent = activeChild?.isSelf ?? false;

  const available = useQuery({
    queryKey: ['available-exams'],
    queryFn: () => apiFetch<{ exams: AvailableExam[] }>('/api/cbt/available'),
    enabled: isStudent,
  });

  const start = useMutation({
    mutationFn: (examId: string) =>
      apiFetch<{ attemptId: string }>(`/api/cbt/exams/${examId}/start`, { method: 'POST' }),
    onSuccess: (data) => navigate(`/exam/${data.attemptId}`),
  });

  const feed = useQuery({
    queryKey: ['announcement-feed'],
    queryFn: () =>
      apiFetch<{ id: string; title: string; body: string; createdAt: string }[]>(
        '/api/announcements/feed',
      ),
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-xl font-semibold">
          Hello, {session?.user.name ?? 'Student'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {activeChild?.isSelf
            ? (activeChild.regNumber ?? 'Your school at a glance')
            : activeChild
              ? `${activeChild.name} · ${childClass(activeChild)}`
              : 'Your school at a glance'}
        </p>
      </div>

      <div className="stagger grid gap-3 sm:grid-cols-2">
        {quickLinks.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="card-lift flex min-h-16 items-center gap-3 rounded-lg border border-border bg-card px-4 text-sm font-medium shadow-sm hover:bg-muted"
          >
            <link.icon className="size-5 text-primary" aria-hidden="true" />
            {t(link.label)}
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Announcements</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          {(feed.data ?? []).length === 0 ? (
            <p className="text-muted-foreground">No announcements right now.</p>
          ) : (
            feed.data?.slice(0, 5).map((row) => (
              <div key={row.id} className="rounded-md border border-border p-3">
                <p className="font-medium">{row.title}</p>
                <p className="text-muted-foreground">{row.body}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {isStudent ? (
        <Card>
          <CardHeader>
            <CardTitle>Exams</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
          {(available.data?.exams ?? []).length === 0 ? (
            <p className="text-muted-foreground">No exams available right now.</p>
          ) : (
            available.data?.exams.map((exam) => (
              <div key={exam.id} className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{exam.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {exam.subjectName} · {exam.durationMinutes} min · {exam.status}
                    {exam.maxAttempts > 1
                      ? ` · ${exam.attempts}/${exam.maxAttempts} attempts`
                      : ''}
                  </p>
                </div>
                {exam.activeAttemptId ? (
                  <Button onClick={() => navigate(`/exam/${exam.activeAttemptId}`)}>
                    Resume
                  </Button>
                ) : exam.attempts >= exam.maxAttempts ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                    <Check className="size-3.5" aria-hidden="true" />
                    Taken
                  </span>
                ) : (
                  <Button
                    onClick={() => start.mutate(exam.id)}
                    loading={start.isPending}
                  >
                    Start
                  </Button>
                )}
              </div>
            ))
          )}
          {start.error ? (
            <p role="alert" className="text-destructive">
              {start.error instanceof Error ? start.error.message : 'Could not start the exam'}
            </p>
          ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
