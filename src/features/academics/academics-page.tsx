import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { ApiError, apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';
import { hasAnyRole, useSession } from '../../lib/session';
import { ACADEMIC_ROLES } from '../../lib/roles';

type Session = { id: string; name: string; isCurrent: boolean };
type Term = { id: string; sessionId: string; name: string; isCurrent: boolean };
type ClassLevel = { id: string; name: string };
type ClassRow = {
  id: string;
  name: string;
  levelName: string;
  classLevelId: string;
  classTeacherId: string | null;
  classTeacherName: string | null;
};
type Subject = { id: string; name: string; code: string };

const tabs = [
  { id: 'sessions', label: 'Sessions and terms' },
  { id: 'classes', label: 'Classes' },
  { id: 'subjects', label: 'Subjects' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'lessons', label: 'Lesson plans' },
  { id: 'curriculum', label: 'Curriculum' },
  { id: 'materials', label: 'Materials' },
  { id: 'discussions', label: 'Discussions' },
  { id: 'quizzes', label: 'Quizzes' },
  { id: 'promotion', label: 'Promotion' },
] as const;

type TabId = (typeof tabs)[number]['id'];

function useCanManage() {
  const { data } = useSession();
  return hasAnyRole(data?.user, ['school_admin']);
}

function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error instanceof ApiError ? error.message : 'Something went wrong'}
    </p>
  );
}

type Slot = {
  id: string;
  classId: string;
  className: string;
  levelName: string;
  subjectId: string;
  subjectName: string;
  teacherId: string | null;
  teacherName: string | null;
  termId: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
};

type StaffOption = { id: string; userId: string; name: string; role: string };

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

function TimetableTab() {
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [termId, setTermId] = useState('');
  const [day, setDay] = useState<string>('monday');
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('08:45');
  const [subjectId, setSubjectId] = useState('');
  const [teacherId, setTeacherId] = useState('');

  const classRows = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const staff = useQuery({
    queryKey: ['staff-options'],
    queryFn: () => apiFetch<{ rows: StaffOption[] }>('/api/staff?pageSize=50'),
  });

  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const slots = useQuery({
    queryKey: ['timetable', classId, effectiveTermId],
    queryFn: () =>
      apiFetch<Slot[]>(
        `/api/academics/timetable?classId=${classId}&termId=${effectiveTermId}`,
      ),
    enabled: Boolean(classId && effectiveTermId),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/academics/timetable', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          subjectId,
          termId: effectiveTermId,
          dayOfWeek: day,
          startTime: start,
          endTime: end,
          ...(teacherId ? { teacherId } : {}),
        }),
      }),
    onSuccess: () => {
      setSubjectId('');
      queryClient.invalidateQueries({ queryKey: ['timetable', classId, effectiveTermId] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/academics/timetable/${id}`, { method: 'DELETE' }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['timetable', classId, effectiveTermId] }),
  });

  const rows = slots.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Timetable</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Timetable class"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={classId}
              onChange={(event) => setClassId(event.target.value)}
            >
              <option value="">Select class</option>
              {(classRows.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.levelName} {row.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Timetable term"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={effectiveTermId}
              onChange={(event) => setTermId(event.target.value)}
            >
              {(terms.data ?? []).map((term) => (
                <option key={term.id} value={term.id}>
                  {term.name.charAt(0).toUpperCase() + term.name.slice(1)}
                  {term.isCurrent ? ' (current)' : ''}
                </option>
              ))}
            </select>
          </div>

          {!classId ? (
            <p className="text-sm text-muted-foreground">Select a class to see its week.</p>
          ) : (
            <>
              {canManage ? (
                <form
                  className="flex flex-wrap items-end gap-2 rounded-md border border-border p-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    create.mutate();
                  }}
                >
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-muted-foreground" htmlFor="slot-day">
                      Day
                    </label>
                    <select
                      id="slot-day"
                      className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                      value={day}
                      onChange={(event) => setDay(event.target.value)}
                    >
                      {DAYS.map((value) => (
                        <option key={value} value={value} className="capitalize">
                          {value.charAt(0).toUpperCase() + value.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-muted-foreground" htmlFor="slot-start">
                      Start
                    </label>
                    <Input
                      id="slot-start"
                      type="time"
                      className="w-28"
                      value={start}
                      onChange={(event) => setStart(event.target.value)}
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-muted-foreground" htmlFor="slot-end">
                      End
                    </label>
                    <Input
                      id="slot-end"
                      type="time"
                      className="w-28"
                      value={end}
                      onChange={(event) => setEnd(event.target.value)}
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-muted-foreground" htmlFor="slot-subject">
                      Subject
                    </label>
                    <select
                      id="slot-subject"
                      className="h-11 min-w-36 rounded-md border border-border bg-card px-3 text-sm"
                      value={subjectId}
                      onChange={(event) => setSubjectId(event.target.value)}
                      required
                    >
                      <option value="">Subject</option>
                      {(subjects.data ?? []).map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-muted-foreground" htmlFor="slot-teacher">
                      Teacher
                    </label>
                    <select
                      id="slot-teacher"
                      className="h-11 min-w-36 rounded-md border border-border bg-card px-3 text-sm"
                      value={teacherId}
                      onChange={(event) => setTeacherId(event.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {(staff.data?.rows ?? []).map((row) => (
                        <option key={row.id} value={row.userId}>
                          {row.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button type="submit" disabled={!subjectId} loading={create.isPending}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add period
                  </Button>
                  <ErrorText error={create.error} />
                </form>
              ) : null}

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {DAYS.map((value) => {
                  const daySlots = rows
                    .filter((slot) => slot.dayOfWeek === value)
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));
                  return (
                    <div key={value} className="rounded-md border border-border">
                      <p className="border-b border-border px-3 py-2 text-sm font-medium capitalize">
                        {value}
                      </p>
                      <ul className="flex flex-col divide-y divide-border text-sm">
                        {daySlots.length === 0 ? (
                          <li className="px-3 py-2 text-muted-foreground">No periods</li>
                        ) : (
                          daySlots.map((slot) => (
                            <li
                              key={slot.id}
                              className="flex items-start justify-between gap-2 px-3 py-2"
                            >
                              <span>
                                <span className="block font-mono text-xs text-muted-foreground">
                                  {slot.startTime}–{slot.endTime}
                                </span>
                                <span className="font-medium">{slot.subjectName}</span>
                                {slot.teacherName ? (
                                  <span className="block text-xs text-muted-foreground">
                                    {slot.teacherName}
                                  </span>
                                ) : null}
                              </span>
                              {canManage ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Delete ${slot.subjectName} on ${value}`}
                                  onClick={() => remove.mutate(slot.id)}
                                >
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </Button>
                              ) : null}
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}function EmptyRow({ colSpan, label }: { colSpan: number; label: string }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="text-center text-muted-foreground">
        {label}
      </TableCell>
    </TableRow>
  );
}

type LessonRow = {
  id: string;
  classId: string;
  className: string;
  levelName: string;
  subjectId: string;
  subjectName: string;
  termId: string;
  termName: string;
  teacherId: string | null;
  teacherName: string | null;
  week: number;
  topic: string;
  objectives: string | null;
  activities: string | null;
  materials: string | null;
  assessment: string | null;
  notes: string | null;
  status: string;
  createdAt: string;
};

function LessonPlansTab() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const canApprove = hasAnyRole(session?.user, [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
  ]);
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [form, setForm] = useState({
    week: '1',
    topic: '',
    objectives: '',
    activities: '',
    materials: '',
    assessment: '',
  });

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; levelName: string }[]>('/api/academics/classes'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const plans = useQuery({
    queryKey: ['lessons', classId, subjectId, effectiveTermId],
    queryFn: () =>
      apiFetch<LessonRow[]>(
        `/api/lessons?classId=${classId}&subjectId=${subjectId}&termId=${effectiveTermId}`,
      ),
    enabled: Boolean(classId && subjectId && effectiveTermId),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['lessons'] });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/lessons', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          subjectId,
          termId: effectiveTermId,
          week: Number(form.week),
          topic: form.topic,
          ...(form.objectives ? { objectives: form.objectives } : {}),
          ...(form.activities ? { activities: form.activities } : {}),
          ...(form.materials ? { materials: form.materials } : {}),
          ...(form.assessment ? { assessment: form.assessment } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ week: form.week, topic: '', objectives: '', activities: '', materials: '', assessment: '' });
      refresh();
    },
  });

  const approve = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/lessons/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/lessons/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Lesson plans and schemes of work</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Lesson class"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="">Select class</option>
            {(classes.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Lesson subject"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
          >
            <option value="">Select subject</option>
            {(subjects.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Lesson term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => setTermId(event.target.value)}
          >
            {(terms.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                {row.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
        </div>

        {classId && subjectId && effectiveTermId ? (
          <form
            className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="lesson-week">
                Week
              </label>
              <Input
                id="lesson-week"
                type="number"
                min={1}
                max={40}
                value={form.week}
                onChange={(event) => setForm({ ...form, week: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="lesson-topic">
                Topic
              </label>
              <Input
                id="lesson-topic"
                value={form.topic}
                onChange={(event) => setForm({ ...form, topic: event.target.value })}
                required
              />
            </div>
            {(
              [
                ['objectives', 'Objectives', 'What the students should be able to do'],
                ['activities', 'Activities', 'Teaching steps and class work'],
                ['materials', 'Materials', 'Textbooks, charts, equipment'],
                ['assessment', 'Assessment', 'How you will check learning'],
              ] as const
            ).map(([key, label, placeholder]) => (
              <div key={key} className="flex flex-col gap-1.5 sm:col-span-2">
                <label className="text-sm font-medium" htmlFor={`lesson-${key}`}>
                  {label}
                </label>
                <textarea
                  id={`lesson-${key}`}
                  className="min-h-16 rounded-md border border-border bg-card p-3 text-sm"
                  placeholder={placeholder}
                  value={form[key]}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                />
              </div>
            ))}
            <div className="sm:col-span-2">
              <Button type="submit" loading={create.isPending} disabled={!form.topic}>
                <Plus className="size-4" aria-hidden="true" />
                Add lesson plan
              </Button>
              <ErrorText error={create.error} />
            </div>
          </form>
        ) : null}

        {!classId || !subjectId || !effectiveTermId ? (
          <p className="text-sm text-muted-foreground">
            Select a class, subject and term to see its lesson plans.
          </p>
        ) : (plans.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No lesson plans for this selection.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(plans.data ?? []).map((row) => (
              <li key={row.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      Week {row.week} · {row.topic}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {row.levelName} {row.className} · {row.subjectName} ·{' '}
                      {row.termName} term · {row.teacherName ?? 'No teacher'}
                    </p>
                    <span
                      className={cn(
                        'mt-1 inline-block rounded-full px-2 py-0.5 text-xs capitalize',
                        row.status === 'approved'
                          ? 'bg-primary/10 text-primary'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {row.status}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {canApprove && row.status !== 'approved' ? (
                      <Button
                        variant="ghost"
                        onClick={() => approve.mutate({ id: row.id, status: 'approved' })}
                      >
                        Approve
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${row.topic}`}
                      onClick={() => remove.mutate(row.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                {row.objectives ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Objectives: </span>
                    {row.objectives}
                  </p>
                ) : null}
                {row.activities ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Activities: </span>
                    {row.activities}
                  </p>
                ) : null}
                {row.materials ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Materials: </span>
                    {row.materials}
                  </p>
                ) : null}
                {row.assessment ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Assessment: </span>
                    {row.assessment}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

type CurriculumRow = {
  id: string;
  classLevelId: string;
  levelName: string;
  subjectId: string;
  subjectName: string;
  termId: string;
  termName: string;
  week: number;
  topic: string;
  objectives: string | null;
  notes: string | null;
  status: string;
};

function CurriculumTab() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const canWrite = hasAnyRole(session?.user, ACADEMIC_ROLES);
  const [classLevelId, setClassLevelId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [form, setForm] = useState({ week: '1', topic: '', objectives: '' });

  const levels = useQuery({
    queryKey: ['class-levels'],
    queryFn: () => apiFetch<ClassLevel[]>('/api/academics/class-levels'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const topics = useQuery({
    queryKey: ['curriculum', classLevelId, subjectId, effectiveTermId],
    queryFn: () =>
      apiFetch<CurriculumRow[]>(
        `/api/curriculum?classLevelId=${classLevelId}&subjectId=${subjectId}&termId=${effectiveTermId}`,
      ),
    enabled: Boolean(classLevelId && subjectId && effectiveTermId),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['curriculum'] });

  const add = useMutation({
    mutationFn: () =>
      apiFetch('/api/curriculum', {
        method: 'POST',
        body: JSON.stringify({
          classLevelId,
          subjectId,
          termId: effectiveTermId,
          week: Number(form.week),
          topic: form.topic,
          ...(form.objectives ? { objectives: form.objectives } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ week: form.week, topic: '', objectives: '' });
      refresh();
    },
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/curriculum/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/curriculum/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Curriculum mapping</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Curriculum class level"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classLevelId}
            onChange={(event) => setClassLevelId(event.target.value)}
          >
            <option value="">Select class level</option>
            {(levels.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Curriculum subject"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
          >
            <option value="">Select subject</option>
            {(subjects.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Curriculum term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => setTermId(event.target.value)}
          >
            {(terms.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                {row.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
        </div>

        {classLevelId && subjectId && effectiveTermId && canWrite ? (
          <form
            className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              add.mutate();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="curriculum-week">
                Week
              </label>
              <Input
                id="curriculum-week"
                type="number"
                min={1}
                max={40}
                value={form.week}
                onChange={(event) => setForm({ ...form, week: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium" htmlFor="curriculum-topic">
                Topic
              </label>
              <Input
                id="curriculum-topic"
                value={form.topic}
                onChange={(event) => setForm({ ...form, topic: event.target.value })}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label className="text-sm font-medium" htmlFor="curriculum-objectives">
                Learning objectives
              </label>
              <textarea
                id="curriculum-objectives"
                className="min-h-16 rounded-md border border-border bg-card p-3 text-sm"
                value={form.objectives}
                onChange={(event) => setForm({ ...form, objectives: event.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" loading={add.isPending} disabled={!form.topic}>
                <Plus className="size-4" aria-hidden="true" />
                Add topic
              </Button>
              <ErrorText error={add.error} />
            </div>
          </form>
        ) : null}

        {!classLevelId || !subjectId || !effectiveTermId ? (
          <p className="text-sm text-muted-foreground">
            Select a class level, subject and term to see the curriculum map.
          </p>
        ) : (topics.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No topics mapped for this selection.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(topics.data ?? []).map((row) => (
              <li key={row.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      Week {row.week} · {row.topic}
                    </p>
                    <span
                      className={cn(
                        'mt-1 inline-block rounded-full px-2 py-0.5 text-xs capitalize',
                        row.status === 'covered'
                          ? 'bg-primary/10 text-primary'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {row.status}
                    </span>
                  </div>
                  {canWrite ? (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setStatus.mutate({
                            id: row.id,
                            status: row.status === 'covered' ? 'planned' : 'covered',
                          })
                        }
                      >
                        {row.status === 'covered' ? 'Mark planned' : 'Mark covered'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${row.topic}`}
                        onClick={() => remove.mutate(row.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : null}
                </div>
                {row.objectives ? (
                  <p className="mt-2 text-xs text-muted-foreground">{row.objectives}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

type MaterialRow = {
  id: string;
  classId: string;
  className: string;
  levelName: string;
  subjectId: string;
  subjectName: string;
  termId: string;
  termName: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  kind: string;
  published: boolean;
  creatorName: string | null;
  createdAt: string;
};

function MaterialsTab() {
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [form, setForm] = useState({
    title: '',
    kind: 'note',
    linkUrl: '',
    body: '',
    published: true,
  });

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; levelName: string }[]>('/api/academics/classes'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const materials = useQuery({
    queryKey: ['materials', classId, subjectId, effectiveTermId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (classId) params.set('classId', classId);
      if (subjectId) params.set('subjectId', subjectId);
      if (effectiveTermId) params.set('termId', effectiveTermId);
      return apiFetch<MaterialRow[]>(`/api/materials?${params.toString()}`);
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['materials'] });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/materials', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          subjectId,
          termId: effectiveTermId,
          title: form.title,
          kind: form.kind,
          published: form.published,
          ...(form.body ? { body: form.body } : {}),
          ...(form.linkUrl ? { linkUrl: form.linkUrl } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ title: '', kind: 'note', linkUrl: '', body: '', published: true });
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/materials/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Learning materials</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Material class"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="">Select class</option>
            {(classes.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Material subject"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
          >
            <option value="">Select subject</option>
            {(subjects.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Material term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => setTermId(event.target.value)}
          >
            {(terms.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                {row.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
        </div>

        {classId && subjectId && effectiveTermId ? (
          <form
            className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <Input
              aria-label="Material title"
              placeholder="Title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              required
            />
            <select
              aria-label="Material kind"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={form.kind}
              onChange={(event) => setForm({ ...form, kind: event.target.value })}
            >
              <option value="note">Note</option>
              <option value="link">Link</option>
              <option value="video">Video</option>
            </select>
            <Input
              aria-label="Material link"
              placeholder="Link (optional)"
              className="sm:col-span-2"
              value={form.linkUrl}
              onChange={(event) => setForm({ ...form, linkUrl: event.target.value })}
            />
            <textarea
              aria-label="Material body"
              placeholder="Notes or instructions (optional)"
              className="min-h-20 rounded-md border border-border bg-card p-3 text-sm sm:col-span-2"
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(event) => setForm({ ...form, published: event.target.checked })}
              />
              Visible to students
            </label>
            <div className="flex justify-end">
              <Button type="submit" loading={create.isPending} disabled={!form.title}>
                <Plus className="size-4" aria-hidden="true" />
                Add material
              </Button>
            </div>
            <ErrorText error={create.error} />
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            Select a class, subject and term to add materials.
          </p>
        )}

        {(materials.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No materials for this selection.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(materials.data ?? []).map((row) => (
              <li key={row.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.levelName} {row.className} · {row.subjectName} · {row.termName}{' '}
                      term · {row.kind} · {row.published ? 'published' : 'hidden'}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${row.title}`}
                    onClick={() => remove.mutate(row.id)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                {row.body ? (
                  <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
                    {row.body}
                  </p>
                ) : null}
                {row.linkUrl ? (
                  <a
                    href={row.linkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs text-primary underline"
                  >
                    {row.linkUrl}
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

type DiscussionRow = {
  id: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  termId: string;
  termName: string;
  title: string;
  body: string | null;
  pinned: boolean;
  creatorName: string | null;
  createdAt: string;
  replies: number;
};
type DiscussionReply = {
  id: string;
  body: string;
  authorId: string | null;
  authorName: string | null;
  createdAt: string;
};

function DiscussionsTab() {
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [form, setForm] = useState({ title: '', body: '' });
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; levelName: string }[]>('/api/academics/classes'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const discussions = useQuery({
    queryKey: ['discussions', classId, subjectId, effectiveTermId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (classId) params.set('classId', classId);
      if (subjectId) params.set('subjectId', subjectId);
      if (effectiveTermId) params.set('termId', effectiveTermId);
      return apiFetch<DiscussionRow[]>(`/api/discussions?${params.toString()}`);
    },
  });
  const detail = useQuery({
    queryKey: ['discussion', openId],
    queryFn: () =>
      apiFetch<{ discussion: DiscussionRow; replies: DiscussionReply[] }>(
        `/api/discussions/detail/${openId}`,
      ),
    enabled: Boolean(openId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['discussions'] });
    queryClient.invalidateQueries({ queryKey: ['discussion'] });
  };

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/discussions', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          subjectId,
          termId: effectiveTermId,
          title: form.title,
          ...(form.body ? { body: form.body } : {}),
        }),
      }),
    onSuccess: () => {
      setForm({ title: '', body: '' });
      refresh();
    },
  });

  const addReply = useMutation({
    mutationFn: () =>
      apiFetch(`/api/discussions/${openId}/replies`, {
        method: 'POST',
        body: JSON.stringify({ body: reply }),
      }),
    onSuccess: () => {
      setReply('');
      refresh();
    },
  });

  const removeDiscussion = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/discussions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setOpenId(null);
      refresh();
    },
  });

  const removeReply = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/discussions/replies/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Class discussions</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Discussion class"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="">Select class</option>
            {(classes.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Discussion subject"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
          >
            <option value="">Select subject</option>
            {(subjects.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Discussion term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => setTermId(event.target.value)}
          >
            {(terms.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                {row.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
        </div>

        {classId && subjectId && effectiveTermId ? (
          <form
            className="flex flex-col gap-2 rounded-md border border-border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <Input
              aria-label="Discussion title"
              placeholder="Discussion title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              required
            />
            <textarea
              aria-label="Discussion body"
              placeholder="Start the discussion (optional)"
              className="min-h-16 rounded-md border border-border bg-card p-3 text-sm"
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
            />
            <div>
              <Button type="submit" loading={create.isPending} disabled={!form.title}>
                <Plus className="size-4" aria-hidden="true" />
                Post discussion
              </Button>
              <ErrorText error={create.error} />
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            Select a class, subject and term to start a discussion.
          </p>
        )}

        {(discussions.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No discussions for this selection.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(discussions.data ?? []).map((row) => (
              <li key={row.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {row.pinned ? '📌 ' : ''}
                      {row.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {row.className} · {row.subjectName} · {row.termName}{' '}
                      term · {row.creatorName ?? 'Staff'} · {row.replies} replies
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      onClick={() => setOpenId(openId === row.id ? null : row.id)}
                    >
                      {openId === row.id ? 'Hide' : 'Open'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${row.title}`}
                      onClick={() => removeDiscussion.mutate(row.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {openId === row.id ? (
                  <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
                    {row.body ? <p className="text-muted-foreground">{row.body}</p> : null}
                    {(detail.data?.replies ?? []).map((entry) => (
                      <div key={entry.id} className="rounded bg-muted px-3 py-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-muted-foreground">
                            <span className="font-medium text-foreground">
                              {entry.authorName ?? 'Staff'}
                            </span>{' '}
                            · {new Date(entry.createdAt).toLocaleDateString()}
                          </p>
                          <button
                            type="button"
                            aria-label="Delete reply"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => removeReply.mutate(entry.id)}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <p className="mt-1">{entry.body}</p>
                      </div>
                    ))}
                    <form
                      className="flex gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        addReply.mutate();
                      }}
                    >
                      <Input
                        aria-label="Reply"
                        placeholder="Write a reply"
                        value={reply}
                        onChange={(event) => setReply(event.target.value)}
                      />
                      <Button type="submit" disabled={!reply.trim()} loading={addReply.isPending}>
                        Reply
                      </Button>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

type QuizRow = {
  id: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  termId: string;
  termName: string;
  title: string;
  description: string | null;
  published: boolean;
  creatorName: string | null;
  createdAt: string;
  questions: number;
  attempts: number;
};

type QuizQuestionDraft = { prompt: string; options: string[]; correctIndex: number };

function QuizzesTab() {
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [form, setForm] = useState({ title: '', description: '' });
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>([
    { prompt: '', options: ['', '', '', ''], correctIndex: 0 },
  ]);

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; levelName: string }[]>('/api/academics/classes'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const quizzes = useQuery({
    queryKey: ['quizzes', classId, subjectId, effectiveTermId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (classId) params.set('classId', classId);
      if (subjectId) params.set('subjectId', subjectId);
      if (effectiveTermId) params.set('termId', effectiveTermId);
      return apiFetch<QuizRow[]>(`/api/quizzes?${params.toString()}`);
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['quizzes'] });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          classId,
          subjectId,
          termId: effectiveTermId,
          title: form.title,
          ...(form.description ? { description: form.description } : {}),
          questions: questions.map((question) => ({
            prompt: question.prompt,
            options: question.options.filter((option) => option.trim()),
            correctIndex: question.correctIndex,
          })),
        }),
      }),
    onSuccess: () => {
      setForm({ title: '', description: '' });
      setQuestions([{ prompt: '', options: ['', '', '', ''], correctIndex: 0 }]);
      refresh();
    },
  });

  const publish = useMutation({
    mutationFn: ({ id, published }: { id: string; published: boolean }) =>
      apiFetch(`/api/quizzes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ published }),
      }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/quizzes/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const questionsValid =
    questions.every(
      (question) =>
        question.prompt.trim() && question.options.filter((option) => option.trim()).length >= 2,
    ) && questions.every((question) => question.correctIndex < question.options.filter((option) => option.trim()).length);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quizzes</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Quiz class"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="">Select class</option>
            {(classes.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Quiz subject"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
          >
            <option value="">Select subject</option>
            {(subjects.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Quiz term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => setTermId(event.target.value)}
          >
            {(terms.data ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name.charAt(0).toUpperCase() + row.name.slice(1)}
                {row.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
        </div>

        {classId && subjectId && effectiveTermId ? (
          <form
            className="flex flex-col gap-3 rounded-md border border-border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <Input
              aria-label="Quiz title"
              placeholder="Quiz title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              required
            />
            <Input
              aria-label="Quiz description"
              placeholder="Description (optional)"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />

            {questions.map((question, index) => (
              <div key={index} className="flex flex-col gap-2 rounded-md bg-muted/50 p-2">
                <div className="flex gap-2">
                  <Input
                    aria-label={`Question ${index + 1} prompt`}
                    placeholder={`Question ${index + 1}`}
                    value={question.prompt}
                    onChange={(event) =>
                      setQuestions(
                        questions.map((row, i) =>
                          i === index ? { ...row, prompt: event.target.value } : row,
                        ),
                      )
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove question ${index + 1}`}
                    disabled={questions.length === 1}
                    onClick={() => setQuestions(questions.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {question.options.map((option, optionIndex) => (
                    <div key={optionIndex} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${index}`}
                        aria-label={`Correct answer for question ${index + 1} is option ${optionIndex + 1}`}
                        checked={question.correctIndex === optionIndex}
                        onChange={() =>
                          setQuestions(
                            questions.map((row, i) =>
                              i === index ? { ...row, correctIndex: optionIndex } : row,
                            ),
                          )
                        }
                      />
                      <Input
                        aria-label={`Question ${index + 1} option ${optionIndex + 1}`}
                        placeholder={`Option ${optionIndex + 1}`}
                        value={option}
                        onChange={(event) =>
                          setQuestions(
                            questions.map((row, i) =>
                              i === index
                                ? {
                                    ...row,
                                    options: row.options.map((value, oi) =>
                                      oi === optionIndex ? event.target.value : value,
                                    ),
                                  }
                                : row,
                            ),
                          )
                        }
                      />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Tick the radio beside the correct option.
                </p>
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() =>
                  setQuestions([
                    ...questions,
                    { prompt: '', options: ['', '', '', ''], correctIndex: 0 },
                  ])
                }
              >
                <Plus className="size-4" aria-hidden="true" />
                Add question
              </Button>
              <Button
                type="submit"
                loading={create.isPending}
                disabled={!form.title.trim() || !questionsValid}
              >
                Create quiz
              </Button>
            </div>
            <ErrorText error={create.error} />
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            Select a class, subject and term to create a quiz.
          </p>
        )}

        {(quizzes.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No quizzes for this selection.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(quizzes.data ?? []).map((row) => (
              <li key={row.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.className} · {row.subjectName} · {row.termName} term ·{' '}
                      {row.questions} questions · {row.attempts} attempts ·{' '}
                      {row.published ? 'published' : 'draft'}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        publish.mutate({ id: row.id, published: !row.published })
                      }
                    >
                      {row.published ? 'Unpublish' : 'Publish'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${row.title}`}
                      onClick={() => remove.mutate(row.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function AcademicsPage() {
  const [tab, setTab] = useState<TabId>('sessions');

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Academics</h1>
        <p className="text-muted-foreground">Sessions, terms, classes and subjects.</p>
      </div>

      <div role="tablist" aria-label="Academics sections" className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              'inline-flex min-h-11 items-center rounded-md border px-4 text-sm font-medium transition-colors',
              tab === item.id
                ? 'border-primary bg-primary text-on-primary'
                : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'sessions' ? <SessionsTermsTab /> : null}
      {tab === 'classes' ? <ClassesTab /> : null}
      {tab === 'subjects' ? <SubjectsTab /> : null}
      {tab === 'timetable' ? <TimetableTab /> : null}
      {tab === 'lessons' ? <LessonPlansTab /> : null}
      {tab === 'curriculum' ? <CurriculumTab /> : null}
      {tab === 'materials' ? <MaterialsTab /> : null}
      {tab === 'discussions' ? <DiscussionsTab /> : null}
      {tab === 'quizzes' ? <QuizzesTab /> : null}
      {tab === 'promotion' ? <PromotionTab /> : null}
    </div>
  );
}

function SessionsTermsTab() {
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [sessionName, setSessionName] = useState('');
  const [termSessionId, setTermSessionId] = useState('');
  const [termName, setTermName] = useState<'first' | 'second' | 'third'>('first');

  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: () => apiFetch<Session[]>('/api/academics/sessions'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['sessions'] });
    queryClient.invalidateQueries({ queryKey: ['terms'] });
  };

  const createSession = useMutation({
    mutationFn: () =>
      apiFetch('/api/academics/sessions', {
        method: 'POST',
        body: JSON.stringify({ name: sessionName }),
      }),
    onSuccess: () => {
      setSessionName('');
      refresh();
    },
  });

  const setCurrentSession = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/academics/sessions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCurrent: true }),
      }),
    onSuccess: refresh,
  });

  const createTerm = useMutation({
    mutationFn: () =>
      apiFetch('/api/academics/terms', {
        method: 'POST',
        body: JSON.stringify({ sessionId: termSessionId, name: termName }),
      }),
    onSuccess: refresh,
  });

  const setCurrentTerm = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/academics/terms/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCurrent: true }),
      }),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: ({ path }: { path: string }) => apiFetch(path, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const sessionNames = new Map((sessions.data ?? []).map((row) => [row.id, row.name]));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Sessions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {canManage ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                createSession.mutate();
              }}
            >
              <Input
                aria-label="Session name"
                placeholder="2026/2027"
                value={sessionName}
                onChange={(event) => setSessionName(event.target.value)}
                required
              />
              <Button type="submit" loading={createSession.isPending}>
                <Plus className="size-4" aria-hidden="true" />
                Add
              </Button>
            </form>
          ) : null}
          <ErrorText error={createSession.error ?? remove.error} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(sessions.data ?? []).length === 0 ? (
                <EmptyRow colSpan={3} label="No sessions yet" />
              ) : (
                sessions.data?.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell>
                      {row.isCurrent ? (
                        <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                          Current
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Inactive</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage ? (
                        <div className="flex justify-end gap-1">
                          {!row.isCurrent ? (
                            <Button
                              variant="ghost"
                              onClick={() => setCurrentSession.mutate(row.id)}
                            >
                              Set current
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete session ${row.name}`}
                            onClick={() =>
                              remove.mutate({ path: `/api/academics/sessions/${row.id}` })
                            }
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Terms</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {canManage ? (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                createTerm.mutate();
              }}
            >
              <select
                aria-label="Session for term"
                className="h-11 min-w-32 flex-1 rounded-md border border-border bg-card px-3 text-sm"
                value={termSessionId}
                onChange={(event) => setTermSessionId(event.target.value)}
                required
              >
                <option value="">Select session</option>
                {(sessions.data ?? []).map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Term name"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={termName}
                onChange={(event) =>
                  setTermName(event.target.value as 'first' | 'second' | 'third')
                }
              >
                <option value="first">First</option>
                <option value="second">Second</option>
                <option value="third">Third</option>
              </select>
              <Button type="submit" disabled={!termSessionId} loading={createTerm.isPending}>
                <Plus className="size-4" aria-hidden="true" />
                Add
              </Button>
            </form>
          ) : null}
          <ErrorText error={createTerm.error} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Term</TableHead>
                <TableHead>Session</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(terms.data ?? []).length === 0 ? (
                <EmptyRow colSpan={3} label="No terms yet" />
              ) : (
                terms.data?.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium capitalize">
                      {row.name}
                      {row.isCurrent ? (
                        <span className="ml-2 rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                          Current
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {sessionNames.get(row.sessionId) ?? 'Unknown'}
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage ? (
                        <div className="flex justify-end gap-1">
                          {!row.isCurrent ? (
                            <Button variant="ghost" onClick={() => setCurrentTerm.mutate(row.id)}>
                              Set current
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete term ${row.name}`}
                            onClick={() =>
                              remove.mutate({ path: `/api/academics/terms/${row.id}` })
                            }
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function ClassesTab() {
  const canManage = useCanManage();
  const { data: session } = useSession();
  const canAssignFormTeacher = hasAnyRole(session?.user, [
    'principal',
    'school_admin',
    'super_admin',
  ]);
  const queryClient = useQueryClient();
  const [levelName, setLevelName] = useState('');
  const [levelId, setLevelId] = useState('');
  const [arm, setArm] = useState('');
  const [mappedClassId, setMappedClassId] = useState('');
  const [subjectOverrides, setSubjectOverrides] = useState<Record<string, boolean>>({});

  const levels = useQuery({
    queryKey: ['class-levels'],
    queryFn: () => apiFetch<ClassLevel[]>('/api/academics/class-levels'),
  });
  const classRows = useQuery({
    queryKey: ['classes'],
    queryFn: () => apiFetch<ClassRow[]>('/api/academics/classes'),
  });
  const subjectRows = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const classSubjects = useQuery({
    queryKey: ['class-subjects', mappedClassId],
    queryFn: () =>
      apiFetch<{ id: string; subjectId: string; subjectName: string }[]>(
        `/api/academics/class-subjects?classId=${mappedClassId}`,
      ),
    enabled: Boolean(mappedClassId),
  });

  const mappedSubjectIds = new Set(
    (classSubjects.data ?? []).map((row) => row.subjectId),
  );
  const isMapped = (subjectId: string) =>
    subjectOverrides[subjectId] ?? mappedSubjectIds.has(subjectId);

  const saveClassSubjects = useMutation({
    mutationFn: () => {
      const subjectIds = (subjectRows.data ?? [])
        .filter((subject) => isMapped(subject.id))
        .map((subject) => subject.id);
      return apiFetch('/api/academics/class-subjects', {
        method: 'PUT',
        body: JSON.stringify({ classId: mappedClassId, subjectIds }),
      });
    },
    onSuccess: () => {
      setSubjectOverrides({});
      queryClient.invalidateQueries({ queryKey: ['class-subjects', mappedClassId] });
    },
  });

  const mappedClass = (classRows.data ?? []).find((row) => row.id === mappedClassId);

  const staffOptions = useQuery({
    queryKey: ['staff-options'],
    queryFn: () => apiFetch<{ rows: StaffOption[] }>('/api/staff?pageSize=50'),
  });

  const setFormTeacher = useMutation({
    mutationFn: ({ id, classTeacherId }: { id: string; classTeacherId: string | null }) =>
      apiFetch(`/api/academics/classes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ classTeacherId }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['classes'] }),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['class-levels'] });
    queryClient.invalidateQueries({ queryKey: ['classes'] });
  };

  const createLevel = useMutation({
    mutationFn: () =>
      apiFetch('/api/academics/class-levels', {
        method: 'POST',
        body: JSON.stringify({ name: levelName }),
      }),
    onSuccess: () => {
      setLevelName('');
      refresh();
    },
  });

  const createClass = useMutation({
    mutationFn: () =>
      apiFetch('/api/academics/classes', {
        method: 'POST',
        body: JSON.stringify({ classLevelId: levelId, name: arm }),
      }),
    onSuccess: () => {
      setArm('');
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: ({ path }: { path: string }) => apiFetch(path, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Class levels</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {canManage ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                createLevel.mutate();
              }}
            >
              <Input
                aria-label="Class level name"
                placeholder="JSS1"
                value={levelName}
                onChange={(event) => setLevelName(event.target.value)}
                required
              />
              <Button type="submit" loading={createLevel.isPending}>
                <Plus className="size-4" aria-hidden="true" />
                Add
              </Button>
            </form>
          ) : null}
          <ErrorText error={createLevel.error} />
          <ul className="flex flex-col divide-y divide-border">
            {(levels.data ?? []).length === 0 ? (
              <li className="py-3 text-sm text-muted-foreground">No class levels yet</li>
            ) : (
              levels.data?.map((row) => (
                <li key={row.id} className="flex min-h-11 items-center justify-between gap-2">
                  <span className="font-medium">{row.name}</span>
                  {canManage ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete class level ${row.name}`}
                      onClick={() =>
                        remove.mutate({ path: `/api/academics/class-levels/${row.id}` })
                      }
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                </li>
              ))
            )}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Class arms</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {canManage ? (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                createClass.mutate();
              }}
            >
              <select
                aria-label="Class level for arm"
                className="h-11 min-w-32 flex-1 rounded-md border border-border bg-card px-3 text-sm"
                value={levelId}
                onChange={(event) => setLevelId(event.target.value)}
                required
              >
                <option value="">Select level</option>
                {(levels.data ?? []).map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
              <Input
                aria-label="Arm name"
                placeholder="A"
                className="w-20"
                value={arm}
                onChange={(event) => setArm(event.target.value)}
                required
              />
              <Button type="submit" disabled={!levelId} loading={createClass.isPending}>
                <Plus className="size-4" aria-hidden="true" />
                Add
              </Button>
            </form>
          ) : null}
          <ErrorText error={createClass.error} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Form teacher</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(classRows.data ?? []).length === 0 ? (
                <EmptyRow colSpan={3} label="No classes yet" />
              ) : (
                classRows.data?.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">
                      {row.levelName} {row.name}
                    </TableCell>
                    <TableCell>
                      {canAssignFormTeacher ? (
                        <select
                          aria-label={`Form teacher for ${row.levelName} ${row.name}`}
                          className="h-11 w-full min-w-40 rounded-md border border-border bg-card px-2 text-sm"
                          value={row.classTeacherId ?? ''}
                          onChange={(event) =>
                            setFormTeacher.mutate({
                              id: row.id,
                              classTeacherId: event.target.value || null,
                            })
                          }
                        >
                          <option value="">None</option>
                          {(staffOptions.data?.rows ?? []).map((member) => (
                            <option key={member.userId} value={member.userId}>
                              {member.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-sm">{row.classTeacherName ?? 'None'}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setMappedClassId(mappedClassId === row.id ? '' : row.id);
                              setSubjectOverrides({});
                            }}
                          >
                            Subjects
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete class ${row.levelName} ${row.name}`}
                            onClick={() =>
                              remove.mutate({ path: `/api/academics/classes/${row.id}` })
                            }
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {mappedClassId ? (
            <div className="mt-4 flex flex-col gap-3 rounded-md border border-border p-3">
              <p className="text-sm font-medium">
                Subjects for{' '}
                {mappedClass ? `${mappedClass.levelName} ${mappedClass.name}` : 'class'}
              </p>
              <div className="grid gap-1 sm:grid-cols-2">
                {(subjectRows.data ?? []).map((subject) => (
                  <label
                    key={subject.id}
                    className="flex min-h-9 items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={isMapped(subject.id)}
                      onChange={(event) =>
                        setSubjectOverrides({
                          ...subjectOverrides,
                          [subject.id]: event.target.checked,
                        })
                      }
                    />
                    {subject.name}
                  </label>
                ))}
                {(subjectRows.data ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">Add subjects first.</p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => saveClassSubjects.mutate()}
                  loading={saveClassSubjects.isPending}
                >
                  {saveClassSubjects.isPending ? 'Saving...' : 'Save subjects'}
                </Button>
                <Button variant="ghost" onClick={() => setMappedClassId('')}>
                  Close
                </Button>
                {saveClassSubjects.data ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    Subjects saved.
                  </p>
                ) : null}
              </div>
              <ErrorText error={saveClassSubjects.error} />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function SubjectsTab() {
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [csvText, setCsvText] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const subjectRows = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/api/academics/subjects', {
        method: 'POST',
        body: JSON.stringify({ name, code }),
      }),
    onSuccess: () => {
      setName('');
      setCode('');
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/academics/subjects/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['subjects'] }),
  });

  const importSubjects = useMutation({
    mutationFn: () =>
      apiFetch<{ imported: number }>('/api/academics/subjects/import', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      }),
    onSuccess: (data) => {
      setImportNotice(`${data.imported} subject(s) imported.`);
      setCsvText('');
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      queryClient.invalidateQueries({ queryKey: ['class-levels'] });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Subjects</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {canManage ? (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <Input
              aria-label="Subject name"
              placeholder="Mathematics"
              className="min-w-40 flex-1"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <Input
              aria-label="Subject code"
              placeholder="MTH"
              className="w-24"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              required
            />
            <Button type="submit" loading={create.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              Add
            </Button>
          </form>
        ) : null}

        {canManage ? (
          <div className="flex flex-col gap-2 rounded-md border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Import subjects (CSV)</p>
              <a
                className="text-sm text-primary underline"
                href="/api/academics/subjects/import/template"
                download
              >
                Download template
              </a>
            </div>
            <p className="text-xs text-muted-foreground">
              Columns: name, code, category (optional). Existing codes are rejected.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="Subjects CSV file"
              className="text-sm file:mr-3 file:inline-flex file:h-11 file:cursor-pointer file:items-center file:rounded-md file:border file:border-border file:bg-card file:px-4 file:text-sm file:font-medium file:text-card-foreground hover:file:bg-muted"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (file) setCsvText(await file.text());
              }}
            />
            <textarea
              aria-label="Subjects CSV"
              className="min-h-24 w-full rounded-md border border-border bg-card p-3 font-mono text-xs"
              placeholder="name,code,category"
              value={csvText}
              onChange={(event) => setCsvText(event.target.value)}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setImportNotice(null);
                  importSubjects.mutate();
                }}
                disabled={!csvText.trim()} loading={importSubjects.isPending}
              >
                {importSubjects.isPending ? 'Importing...' : 'Import subjects'}
              </Button>
              {importNotice ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {importNotice}
                </p>
              ) : null}
            </div>
            <ErrorText error={importSubjects.error} />
            {importSubjects.error instanceof ApiError &&
            Array.isArray(
              (importSubjects.error.details as { errors?: { row: number; message: string }[] })
                ?.errors,
            ) ? (
              <ul className="list-disc pl-5 text-sm text-destructive">
                {(
                  importSubjects.error.details as {
                    errors: { row: number; message: string }[];
                  }
                ).errors.map((item, index) => (
                  <li key={index}>
                    Row {item.row}: {item.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <ErrorText error={create.error ?? remove.error} />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Subject</TableHead>
              <TableHead>Code</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(subjectRows.data ?? []).length === 0 ? (
              <EmptyRow colSpan={3} label="No subjects yet" />
            ) : (
              subjectRows.data?.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="font-mono text-xs">{row.code}</TableCell>
                  <TableCell className="text-right">
                    {canManage ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete subject ${row.name}`}
                        onClick={() => remove.mutate(row.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

type PromotionOutcome = 'promote' | 'repeat' | 'graduate' | 'withdraw';

type PromotionStudent = {
  studentId: string;
  name: string;
  regNumber: string | null;
  classId: string | null;
  className: string | null;
  levelName: string | null;
  targetClassId: string | null;
  targetClassName: string | null;
  outcome: 'promote' | 'repeat' | 'graduate';
};

type PromotionPlan = {
  levels: { id: string; name: string; orderIndex: number }[];
  classes: { id: string; name: string; levelName: string; classLevelId: string }[];
  students: PromotionStudent[];
  summary: { promote: number; repeat: number; graduate: number };
};

type PromotionDecision = { outcome: PromotionOutcome; targetClassId: string };

type PromotionResult = {
  promote: number;
  repeat: number;
  graduate: number;
  withdraw: number;
  invoicesCreated: number;
  currentTermId: string | null;
};

function PromotionTab() {
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [decisions, setDecisions] = useState<Record<string, PromotionDecision>>({});
  const [filterClassId, setFilterClassId] = useState('');
  const [setCurrentTermId, setSetCurrentTermId] = useState('');
  const [createInvoices, setCreateInvoices] = useState(false);

  const plan = useQuery({
    queryKey: ['promotion-preview'],
    queryFn: () => apiFetch<PromotionPlan>('/api/academics/promotion/preview'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: () => apiFetch<Session[]>('/api/academics/sessions'),
  });

  const sessionNames = new Map((sessions.data ?? []).map((row) => [row.id, row.name]));

  const effective = (row: PromotionStudent) => {
    const decision = decisions[row.studentId];
    return {
      outcome: decision?.outcome ?? row.outcome,
      targetClassId: decision?.targetClassId ?? row.targetClassId ?? '',
    };
  };

  const apply = useMutation({
    mutationFn: () => {
      const rows = plan.data?.students ?? [];
      return apiFetch<PromotionResult>('/api/academics/promotion', {
        method: 'POST',
        body: JSON.stringify({
          decisions: rows.map((row) => {
            const value = effective(row);
            return {
              studentId: row.studentId,
              outcome: value.outcome,
              targetClassId: value.outcome === 'promote' ? value.targetClassId : null,
            };
          }),
          ...(setCurrentTermId ? { setCurrentTermId } : {}),
          ...(createInvoices ? { createInvoices: true } : {}),
        }),
      });
    },
    onSuccess: () => {
      setDecisions({});
      queryClient.invalidateQueries({ queryKey: ['promotion-preview'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['terms'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['score-grid'] });
      queryClient.invalidateQueries({ queryKey: ['results'] });
    },
  });

  const rows = plan.data?.students ?? [];
  const visibleRows = filterClassId
    ? rows.filter((row) => row.classId === filterClassId)
    : rows;
  const counts = { promote: 0, repeat: 0, graduate: 0, withdraw: 0 };
  for (const row of rows) {
    counts[effective(row).outcome] += 1;
  }

  const updateDecision = (studentId: string, patch: Partial<PromotionDecision>) => {
    setDecisions((current) => {
      const row = rows.find((entry) => entry.studentId === studentId);
      const base: PromotionDecision = current[studentId] ?? {
        outcome: row?.outcome ?? 'repeat',
        targetClassId: row?.targetClassId ?? '',
      };
      return { ...current, [studentId]: { ...base, ...patch } };
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>End-of-term rollover</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            Review the suggested moves, change any student's outcome, then apply. Promotion
            moves a student to the next class level; the final level graduates. You can make
            the next term current and raise its invoices in the same step.
          </p>

          <div className="flex flex-wrap items-end gap-3">
            <select
              aria-label="Set current term after promotion"
              className="h-11 min-w-48 rounded-md border border-border bg-card px-3 text-sm"
              value={setCurrentTermId}
              onChange={(event) => setSetCurrentTermId(event.target.value)}
            >
              <option value="">Keep the current term</option>
              {(terms.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {sessionNames.get(row.sessionId) ?? 'Session'} · {row.name}
                  {row.isCurrent ? ' (current)' : ''}
                </option>
              ))}
            </select>

            <label className="flex h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={createInvoices}
                disabled={!setCurrentTermId}
                onChange={(event) => setCreateInvoices(event.target.checked)}
              />
              Create invoices for that term
            </label>

            <Button
              onClick={() => apply.mutate()}
              disabled={!canManage || rows.length === 0} loading={apply.isPending}
            >
              {apply.isPending ? 'Applying...' : `Apply to ${rows.length} students`}
            </Button>
          </div>

          <p className="text-sm text-muted-foreground">
            Planned: {counts.promote} promote, {counts.repeat} repeat, {counts.graduate}{' '}
            graduate, {counts.withdraw} withdraw.
          </p>

          <ErrorText error={plan.error ?? apply.error} />
          {apply.data ? (
            <p role="status" className="text-sm font-medium">
              Promoted {apply.data.promote}, repeated {apply.data.repeat}, graduated{' '}
              {apply.data.graduate}, withdrawn {apply.data.withdraw}.{' '}
              {apply.data.invoicesCreated} invoice(s) created.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Students</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <select
            aria-label="Filter by current class"
            className="h-11 w-56 rounded-md border border-border bg-card px-3 text-sm"
            value={filterClassId}
            onChange={(event) => setFilterClassId(event.target.value)}
          >
            <option value="">All classes</option>
            {(plan.data?.classes ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.levelName} {row.name}
              </option>
            ))}
          </select>

          {plan.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading roster...</p>
          ) : visibleRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active students to promote.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Current class</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>Target class</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.map((row) => {
                  const value = effective(row);
                  return (
                    <TableRow key={row.studentId}>
                      <TableCell>
                        <p className="font-medium">{row.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {row.regNumber ?? 'No reg number'}
                        </p>
                      </TableCell>
                      <TableCell>
                        {row.levelName && row.className
                          ? `${row.levelName} ${row.className}`
                          : 'Unassigned'}
                      </TableCell>
                      <TableCell>
                        <select
                          aria-label={`Outcome for ${row.name}`}
                          className="h-11 rounded-md border border-border bg-card px-2 text-sm"
                          value={value.outcome}
                          disabled={!canManage}
                          onChange={(event) =>
                            updateDecision(row.studentId, {
                              outcome: event.target.value as PromotionOutcome,
                            })
                          }
                        >
                          <option value="promote">Promote</option>
                          <option value="repeat">Repeat</option>
                          <option value="graduate">Graduate</option>
                          <option value="withdraw">Withdraw</option>
                        </select>
                      </TableCell>
                      <TableCell>
                        <select
                          aria-label={`Target class for ${row.name}`}
                          className="h-11 rounded-md border border-border bg-card px-2 text-sm"
                          value={value.targetClassId}
                          disabled={!canManage || value.outcome !== 'promote'}
                          onChange={(event) =>
                            updateDecision(row.studentId, {
                              targetClassId: event.target.value,
                            })
                          }
                        >
                          <option value="">Select class</option>
                          {(plan.data?.classes ?? []).map((klass) => (
                            <option key={klass.id} value={klass.id}>
                              {klass.levelName} {klass.name}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
