import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarCheck,
  CreditCard,
  FileText,
  GraduationCap,
  MonitorCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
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
import { apiFetch } from '../../lib/api';
import { hasAnyRole, useSession } from '../../lib/session';
import { cn } from '../../lib/cn';

type Profile = {
  id: string;
  userId: string;
  name: string;
  regNumber: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  gender: string | null;
  dateOfBirth: string | null;
  admissionDate: string | null;
  photoUrl: string | null;
  classId: string | null;
  className: string | null;
  levelName: string | null;
};

type Guardian = {
  id: string;
  userId: string | null;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  relationship: string | null;
  address: string | null;
  isPrimary: boolean;
};

type Term = {
  id: string;
  name: string;
  isCurrent: boolean;
  startDate: string | null;
  endDate: string | null;
};

type Invoice = {
  id: string;
  invoiceNumber: string;
  totalKobo: number;
  paidKobo: number;
  balanceKobo: number;
  status: string;
  dueDate: string | null;
  createdAt: string;
};

type Payment = {
  id: string;
  invoiceId: string;
  amountKobo: number;
  method: string | null;
  provider: string | null;
  status: string;
  paidAt: string | null;
  createdAt: string;
};

type ExamAttempt = {
  id: string;
  attemptNumber: number;
  status: string;
  score: string | null;
  maxScore: string | null;
  startedAt: string;
  submittedAt: string | null;
};

type ExamEntry = {
  examId: string;
  title: string;
  subjectName: string;
  kind: string;
  examStatus: string;
  durationMinutes: number;
  attempts: ExamAttempt[];
  latestAttempt: ExamAttempt | null;
  takenOnPlatform: boolean;
};

type Score = {
  subjectId: string;
  subjectName: string;
  assessmentTypeId: string;
  assessmentName: string;
  maxScore: number;
  score: string;
  source: string;
  locked: boolean;
};

type AssessmentType = {
  id: string;
  name: string;
  maxScore: number;
  isExam: boolean;
  orderIndex: number;
};

type Breakdown = {
  subjectId: string;
  subjectName: string;
  total: number;
  grade: string;
  remark: string;
  position: number | null;
  missing?: number;
  cbtTotal?: number;
  manualTotal?: number;
  components?: {
    assessmentTypeId: string;
    name: string;
    maxScore: number;
    score: number | null;
    source: string | null;
    taken: boolean;
  }[];
};

type Result = {
  id: string;
  total: string | null;
  average: string | null;
  position: number | null;
  status: string;
  withheld: boolean;
  incomplete: boolean;
  teacherRemark: string | null;
  principalRemark: string | null;
  subjectBreakdown: Breakdown[];
};

type EditForm = {
  name: string;
  classId: string;
  gender: string;
  dateOfBirth: string;
  admissionDate: string;
  phone: string;
  email: string;
  status: string;
  photoUrl: string;
};

type BehaviourRow = {
  id: string;
  type: string;
  category: string | null;
  points: number;
  description: string;
  occurredAt: string;
};

type HealthRow = {
  id: string;
  complaint: string;
  treatment: string | null;
  temperature: string | null;
  visitedAt: string;
};

type TransferRow = {
  id: string;
  direction: 'in' | 'out';
  otherSchool: string | null;
  transferDate: string;
  reason: string | null;
  notes: string | null;
  createdAt: string;
};

type HealthProfileRow = {
  id: string;
  bloodGroup: string | null;
  allergies: string | null;
  conditions: string | null;
  medicalAlert: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  notes: string | null;
};

type ImmunisationRow = {
  id: string;
  vaccine: string;
  dateGiven: string | null;
  notes: string | null;
};

type MedicationRow = {
  id: string;
  name: string;
  dosage: string | null;
  frequency: string | null;
  startDate: string | null;
  endDate: string | null;
  active: boolean;
  notes: string | null;
};

type HealthRecords = {
  profile: HealthProfileRow | null;
  immunisations: ImmunisationRow[];
  medications: MedicationRow[];
};

const HEALTH_FIELDS = [
  'bloodGroup',
  'allergies',
  'conditions',
  'medicalAlert',
  'emergencyContactName',
  'emergencyContactPhone',
  'notes',
] as const;
type HealthKey = (typeof HEALTH_FIELDS)[number];
const HEALTH_LABELS: Record<HealthKey, string> = {
  bloodGroup: 'Blood group',
  allergies: 'Allergies',
  conditions: 'Conditions',
  medicalAlert: 'Medical alert',
  emergencyContactName: 'Emergency contact',
  emergencyContactPhone: 'Emergency phone',
  notes: 'Notes',
};

type CounsellingRow = {
  id: string;
  topic: string;
  notes: string | null;
  sessionAt: string;
};

type SupportPlanRow = {
  id: string;
  title: string;
  category: string | null;
  goals: string | null;
  accommodations: string | null;
  status: string;
  reviewDate: string | null;
};

function useSupportAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      method,
      body,
    }: {
      path: string;
      method: 'POST' | 'PATCH' | 'DELETE';
      body?: Record<string, unknown>;
    }) =>
      apiFetch(path, {
        method,
        ...(method === 'DELETE' ? {} : { body: JSON.stringify(body ?? {}) }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['statement'] }),
  });
}

type Statement = {
  profile: Profile;
  guardians: Guardian[];
  term: Term | null;
  fees: {
    invoices: Invoice[];
    payments: Payment[];
    summary: { expected: number; paid: number; balance: number };
  };
  attendance: {
    counts: Record<string, number>;
    total: number;
    present: number;
    rate: number | null;
  };
  exams: ExamEntry[];
  scores: Score[];
  assessmentTypes: AssessmentType[];
  documents: {
    id: string;
    title: string;
    kind: string;
    url: string;
    notes: string | null;
    createdAt: string;
  }[];
  discounts: {
    id: string;
    name: string;
    type: string;
    value: number;
    createdAt: string;
  }[];
  behaviour: BehaviourRow[];
  health: HealthRow[];
  counselling: CounsellingRow[];
  supportPlans: SupportPlanRow[];
  result: Result | null;
};

type TermRow = { id: string; name: string; isCurrent: boolean };

const TABS = [
  'Overview',
  'Fees',
  'Attendance',
  'Tests & Exams',
  'Results',
  'Documents',
  'Transfers',
  'Health',
  'Support',
] as const;
type Tab = (typeof TABS)[number];

const money = (kobo: number) => `₦${(kobo / 100).toLocaleString()}`;
const termLabel = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

function StatCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-2 font-heading text-xl font-semibold">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        'rounded-full px-2 py-1 text-xs font-medium capitalize',
        status === 'published' || status === 'active' || status === 'paid'
          ? 'bg-primary/10 text-primary'
          : status === 'withheld' || status === 'unpaid' || status === 'incomplete'
            ? 'bg-destructive/10 text-destructive'
            : 'bg-muted text-muted-foreground',
      )}
    >
      {status}
    </span>
  );
}

export function StudentProfilePage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const [tab, setTab] = useState<Tab>('Overview');
  const [termId, setTermId] = useState('');
  const [guardianEmails, setGuardianEmails] = useState<Record<string, string>>({});
  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [documentForm, setDocumentForm] = useState({
    title: '',
    kind: 'other',
    url: '',
    notes: '',
  });
  const [discountForm, setDiscountForm] = useState({
    name: '',
    type: 'percent',
    value: '',
  });
  const [behaviourForm, setBehaviourForm] = useState({
    type: 'incident',
    category: '',
    points: '0',
    description: '',
    occurredAt: new Date().toISOString().slice(0, 10),
  });
  const [healthForm, setHealthForm] = useState({
    complaint: '',
    treatment: '',
    temperature: '',
    visitedAt: new Date().toISOString().slice(0, 10),
  });
  const [counsellingForm, setCounsellingForm] = useState({
    topic: '',
    notes: '',
    sessionAt: new Date().toISOString().slice(0, 10),
  });
  const [planForm, setPlanForm] = useState({
    title: '',
    category: '',
    goals: '',
    accommodations: '',
    reviewDate: '',
  });
  const [transferForm, setTransferForm] = useState({
    direction: 'out' as 'in' | 'out',
    otherSchool: '',
    transferDate: new Date().toISOString().slice(0, 10),
    reason: '',
    notes: '',
  });
  const [healthEdits, setHealthEdits] = useState<Record<string, string>>({});
  const [immunisationForm, setImmunisationForm] = useState({
    vaccine: '',
    dateGiven: '',
    notes: '',
  });
  const [medicationForm, setMedicationForm] = useState({
    name: '',
    dosage: '',
    frequency: '',
    startDate: '',
    endDate: '',
    notes: '',
  });

  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<TermRow[]>('/api/academics/terms'),
  });

  const statement = useQuery({
    queryKey: ['statement', id, termId],
    queryFn: () =>
      apiFetch<Statement>(
        `/api/students/${id}/statement${termId ? `?termId=${termId}` : ''}`,
      ),
    enabled: Boolean(id),
  });

  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () =>
      apiFetch<{ id: string; name: string; levelName: string }[]>('/api/academics/classes'),
    enabled: Boolean(editForm),
  });

  const transfers = useQuery({
    queryKey: ['transfers', id],
    queryFn: () => apiFetch<TransferRow[]>(`/api/students/${id}/transfers`),
    enabled: Boolean(id),
  });

  const addTransfer = useMutation({
    mutationFn: () => {
      if (!id) throw new Error('Missing student');
      return apiFetch(`/api/students/${id}/transfers`, {
        method: 'POST',
        body: JSON.stringify({
          direction: transferForm.direction,
          transferDate: transferForm.transferDate,
          ...(transferForm.otherSchool ? { otherSchool: transferForm.otherSchool } : {}),
          ...(transferForm.reason ? { reason: transferForm.reason } : {}),
          ...(transferForm.notes ? { notes: transferForm.notes } : {}),
        }),
      });
    },
    onSuccess: () => {
      setTransferForm({
        direction: 'out',
        otherSchool: '',
        transferDate: new Date().toISOString().slice(0, 10),
        reason: '',
        notes: '',
      });
      queryClient.invalidateQueries({ queryKey: ['transfers', id] });
    },
  });

  const removeTransfer = useMutation({
    mutationFn: (transferId: string) =>
      apiFetch(`/api/students/transfers/${transferId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['transfers', id] }),
  });

  const healthRecords = useQuery({
    queryKey: ['health-records', id],
    queryFn: () => apiFetch<HealthRecords>(`/api/students/${id}/health-records`),
    enabled: Boolean(id),
  });

  const healthValue = (key: HealthKey): string =>
    healthEdits[key] ?? (healthRecords.data?.profile?.[key] ?? '');

  const saveHealth = useMutation({
    mutationFn: () => {
      if (!id) throw new Error('Missing student');
      return apiFetch(`/api/students/${id}/health-records`, {
        method: 'PUT',
        body: JSON.stringify(
          Object.fromEntries(HEALTH_FIELDS.map((key) => [key, healthValue(key)])),
        ),
      });
    },
    onSuccess: () => {
      setHealthEdits({});
      queryClient.invalidateQueries({ queryKey: ['health-records', id] });
    },
  });

  const addImmunisation = useMutation({
    mutationFn: () => {
      if (!id) throw new Error('Missing student');
      return apiFetch(`/api/students/${id}/immunisations`, {
        method: 'POST',
        body: JSON.stringify({
          vaccine: immunisationForm.vaccine,
          ...(immunisationForm.dateGiven ? { dateGiven: immunisationForm.dateGiven } : {}),
          ...(immunisationForm.notes ? { notes: immunisationForm.notes } : {}),
        }),
      });
    },
    onSuccess: () => {
      setImmunisationForm({ vaccine: '', dateGiven: '', notes: '' });
      queryClient.invalidateQueries({ queryKey: ['health-records', id] });
    },
  });

  const removeImmunisation = useMutation({
    mutationFn: (rowId: string) =>
      apiFetch(`/api/students/immunisations/${rowId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-records', id] }),
  });

  const addMedication = useMutation({
    mutationFn: () => {
      if (!id) throw new Error('Missing student');
      return apiFetch(`/api/students/${id}/medications`, {
        method: 'POST',
        body: JSON.stringify({
          name: medicationForm.name,
          ...(medicationForm.dosage ? { dosage: medicationForm.dosage } : {}),
          ...(medicationForm.frequency ? { frequency: medicationForm.frequency } : {}),
          ...(medicationForm.startDate ? { startDate: medicationForm.startDate } : {}),
          ...(medicationForm.endDate ? { endDate: medicationForm.endDate } : {}),
          ...(medicationForm.notes ? { notes: medicationForm.notes } : {}),
        }),
      });
    },
    onSuccess: () => {
      setMedicationForm({
        name: '',
        dosage: '',
        frequency: '',
        startDate: '',
        endDate: '',
        notes: '',
      });
      queryClient.invalidateQueries({ queryKey: ['health-records', id] });
    },
  });

  const toggleMedication = useMutation({
    mutationFn: ({ rowId, active }: { rowId: string; active: boolean }) =>
      apiFetch(`/api/students/medications/${rowId}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-records', id] }),
  });

  const removeMedication = useMutation({
    mutationFn: (rowId: string) =>
      apiFetch(`/api/students/medications/${rowId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['health-records', id] }),
  });

  const updateStudent = useMutation({
    mutationFn: (values: EditForm) => {
      if (!id) throw new Error('Missing student');
      return apiFetch(`/api/students/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: values.name,
          ...(values.classId ? { classId: values.classId } : {}),
          ...(values.gender ? { gender: values.gender } : {}),
          ...(values.dateOfBirth ? { dateOfBirth: values.dateOfBirth } : {}),
          ...(values.admissionDate ? { admissionDate: values.admissionDate } : {}),
          phone: values.phone,
          ...(values.email ? { email: values.email } : {}),
          status: values.status,
          photoUrl: values.photoUrl,
        }),
      });
    },
    onSuccess: () => {
      setEditForm(null);
      queryClient.invalidateQueries({ queryKey: ['statement'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
  });

  const createGuardianAccount = useMutation({
    mutationFn: ({ guardianId, email }: { guardianId: string; email: string }) => {
      if (!id) throw new Error('Missing student');
      return apiFetch<{ linked: boolean; userId: string; tempPassword: string | null }>(
        `/api/students/${id}/guardians/${guardianId}/account`,
        {
          method: 'POST',
          body: JSON.stringify(email ? { email } : {}),
        },
      );
    },
    onSuccess: (result) => {
      setAccountNotice(
        result.tempPassword
          ? `Parent login created. Temporary password: ${result.tempPassword} (shown once)`
          : 'Guardian linked to an existing parent account.',
      );
      queryClient.invalidateQueries({ queryKey: ['statement'] });
    },
  });

  const resetGuardianPassword = useMutation({
    mutationFn: (userId: string) =>
      apiFetch<{ tempPassword: string }>(`/api/users/${userId}/reset-password`, {
        method: 'POST',
      }),
    onSuccess: (result) =>
      setAccountNotice(`New temporary password: ${result.tempPassword} (shown once)`),
  });

  const addDocument = useMutation({
    mutationFn: () => {
      if (!id) throw new Error('Missing student');
      return apiFetch(`/api/students/${id}/documents`, {
        method: 'POST',
        body: JSON.stringify({
          title: documentForm.title,
          kind: documentForm.kind,
          url: documentForm.url,
          ...(documentForm.notes ? { notes: documentForm.notes } : {}),
        }),
      });
    },
    onSuccess: () => {
      setDocumentForm({ title: '', kind: 'other', url: '', notes: '' });
      queryClient.invalidateQueries({ queryKey: ['statement'] });
    },
  });

  const removeDocument = useMutation({
    mutationFn: (documentId: string) =>
      apiFetch(`/api/students/documents/${documentId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['statement'] }),
  });

  const addDiscount = useMutation({    mutationFn: () => {
      if (!id) throw new Error('Missing student');
      const termId = statement.data?.term?.id;
      if (!termId) throw new Error('Select a term first');
      return apiFetch('/api/fees/discounts', {
        method: 'POST',
        body: JSON.stringify({
          studentId: id,
          termId,
          name: discountForm.name,
          type: discountForm.type,
          value:
            discountForm.type === 'percent'
              ? Number(discountForm.value)
              : Math.round(Number(discountForm.value) * 100),
        }),
      });
    },
    onSuccess: () => {
      setDiscountForm({ name: '', type: 'percent', value: '' });
      queryClient.invalidateQueries({ queryKey: ['statement'] });
    },
  });

  const removeDiscount = useMutation({
    mutationFn: (discountId: string) =>
      apiFetch(`/api/fees/discounts/${discountId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['statement'] }),
  });

  const reapplyDiscounts = useMutation({
    mutationFn: () => {
      if (!id) throw new Error('Missing student');
      const termId = statement.data?.term?.id;
      if (!termId) throw new Error('Select a term first');
      return apiFetch<{ updated: number; skipped: number }>(
        '/api/fees/discounts/reapply',
        { method: 'POST', body: JSON.stringify({ studentId: id, termId }) },
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['statement'] }),
  });

  const support = useSupportAction();

  if (statement.isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading student...</p>;
  }
  if (statement.error || !statement.data) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        This student could not be loaded. They may have been removed or belong to another
        school.
      </p>
    );
  }

  const data = statement.data;
  const { profile, guardians, fees, attendance, exams, scores, assessmentTypes, documents, discounts, behaviour, health, counselling, supportPlans, result } =
    data;
  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || data.term?.id || '';

  const scoresBySubject = new Map<string, Score[]>();
  for (const row of scores) {
    const list = scoresBySubject.get(row.subjectId) ?? [];
    list.push(row);
    scoresBySubject.set(row.subjectId, list);
  }
  const subjectIds = [...scoresBySubject.keys()];

  const examsTaken = exams.filter((exam) => exam.takenOnPlatform).length;
  const canWriteRecords = hasAnyRole(session?.user, [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
    'registrar',
  ]);
  const canWriteHealth = hasAnyRole(session?.user, [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
    'nurse',
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to="/admin/students"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to students
          </Link>
          <h1 className="mt-1 font-heading text-2xl font-semibold">{profile.name}</h1>
          {profile.photoUrl ? (
            <img
              src={profile.photoUrl}
              alt=""
              className="mt-2 size-16 rounded-full border border-border object-cover"
            />
          ) : null}
          <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <span className="font-mono text-sm">{profile.regNumber ?? 'No reg number'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {profile.levelName && profile.className
                ? `${profile.levelName} ${profile.className}`
                : 'Unassigned'}
            </span>
            <StatusBadge status={profile.status} />
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Term"
            className="h-11 rounded-md border border-border bg-card px-3 text-sm"
            value={effectiveTermId}
            onChange={(event) => setTermId(event.target.value)}
          >
            <option value="">Current term</option>
            {(terms.data ?? []).map((term) => (
              <option key={term.id} value={term.id}>
                {termLabel(term.name)}
                {term.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
          <Link
            to={`/admin/students/${id}/transcript`}
            className="inline-flex h-11 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted"
          >
            <FileText className="size-4" aria-hidden="true" />
            Transcript
          </Link>
          <Link
            to={`/admin/students/${id}/id-card`}
            className="inline-flex h-11 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted"
          >
            <GraduationCap className="size-4" aria-hidden="true" />
            ID card
          </Link>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Student sections"
        className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1"
      >
        {TABS.map((item) => (
          <button
            key={item}
            role="tab"
            type="button"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
            className={cn(
              'rounded-md px-3 py-2 text-sm font-medium transition-colors',
              tab === item
                ? 'bg-primary text-on-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === 'Overview' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={<CreditCard className="size-4" aria-hidden="true" />}
              label="Fees"
              value={money(fees.summary.balance)}
              hint={`Outstanding of ${money(fees.summary.expected)}`}
            />
            <StatCard
              icon={<CalendarCheck className="size-4" aria-hidden="true" />}
              label="Attendance"
              value={attendance.rate === null ? 'No records' : `${attendance.rate}%`}
              hint={`${attendance.present} present of ${attendance.total} days`}
            />
            <StatCard
              icon={<MonitorCheck className="size-4" aria-hidden="true" />}
              label="Exams online"
              value={`${examsTaken} / ${exams.length}`}
              hint="Taken on the platform this term"
            />
            <StatCard
              icon={<GraduationCap className="size-4" aria-hidden="true" />}
              label="Result"
              value={result ? (result.position ? `Position ${result.position}` : result.status) : 'Not computed'}
              hint={result ? `Average ${result.average ?? '-'}` : 'Compute from the Results page'}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle>Profile</CardTitle>
                {!editForm ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setEditForm({
                        name: profile.name,
                        classId: profile.classId ?? '',
                        gender: profile.gender ?? '',
                        dateOfBirth: profile.dateOfBirth ?? '',
                        admissionDate: profile.admissionDate ?? '',
                        phone: profile.phone ?? '',
                        email: profile.email ?? '',
                        status: profile.status,
                        photoUrl: profile.photoUrl ?? '',
                      })
                    }
                  >
                    Edit
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent>
                {editForm ? (
                  <form
                    className="grid gap-3 sm:grid-cols-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      updateStudent.mutate(editForm);
                    }}
                  >
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <label className="text-sm font-medium" htmlFor="edit-student-name">
                        Full name
                      </label>
                      <Input
                        id="edit-student-name"
                        value={editForm.name}
                        onChange={(event) =>
                          setEditForm({ ...editForm, name: event.target.value })
                        }
                        required
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="edit-student-class">
                        Class
                      </label>
                      <select
                        id="edit-student-class"
                        className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                        value={editForm.classId}
                        onChange={(event) =>
                          setEditForm({ ...editForm, classId: event.target.value })
                        }
                      >
                        <option value="">Unassigned</option>
                        {(classes.data ?? []).map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.levelName} {row.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="edit-student-status">
                        Status
                      </label>
                      <select
                        id="edit-student-status"
                        className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                        value={editForm.status}
                        onChange={(event) =>
                          setEditForm({ ...editForm, status: event.target.value })
                        }
                      >
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                        <option value="graduated">Graduated</option>
                        <option value="withdrawn">Withdrawn</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="edit-student-gender">
                        Gender
                      </label>
                      <select
                        id="edit-student-gender"
                        className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                        value={editForm.gender}
                        onChange={(event) =>
                          setEditForm({ ...editForm, gender: event.target.value })
                        }
                      >
                        <option value="">Not set</option>
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                        <option value="other">Other</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="edit-student-dob">
                        Date of birth
                      </label>
                      <Input
                        id="edit-student-dob"
                        type="date"
                        value={editForm.dateOfBirth}
                        onChange={(event) =>
                          setEditForm({ ...editForm, dateOfBirth: event.target.value })
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="edit-student-admission">
                        Admission date
                      </label>
                      <Input
                        id="edit-student-admission"
                        type="date"
                        value={editForm.admissionDate}
                        onChange={(event) =>
                          setEditForm({ ...editForm, admissionDate: event.target.value })
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="edit-student-phone">
                        Phone
                      </label>
                      <Input
                        id="edit-student-phone"
                        value={editForm.phone}
                        onChange={(event) =>
                          setEditForm({ ...editForm, phone: event.target.value })
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium" htmlFor="edit-student-email">
                        Email
                      </label>
                      <Input
                        id="edit-student-email"
                        type="email"
                        value={editForm.email}
                        onChange={(event) =>
                          setEditForm({ ...editForm, email: event.target.value })
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <label className="text-sm font-medium" htmlFor="edit-student-photo">
                        Photo URL
                      </label>
                      <Input
                        id="edit-student-photo"
                        value={editForm.photoUrl}
                        onChange={(event) =>
                          setEditForm({ ...editForm, photoUrl: event.target.value })
                        }
                      />
                    </div>

                    {updateStudent.error ? (
                      <p role="alert" className="text-sm text-destructive sm:col-span-2">
                        {updateStudent.error instanceof Error
                          ? updateStudent.error.message
                          : 'Could not save'}
                      </p>
                    ) : null}

                    <div className="flex gap-2 sm:col-span-2">
                      <Button type="submit" loading={updateStudent.isPending}>
                        {updateStudent.isPending ? 'Saving...' : 'Save changes'}
                      </Button>
                      <Button variant="ghost" onClick={() => setEditForm(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <p>
                      <span className="text-muted-foreground">Gender: </span>
                      {profile.gender ?? '-'}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Date of birth: </span>
                      {profile.dateOfBirth ?? '-'}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Admission date: </span>
                      {profile.admissionDate ?? '-'}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Phone: </span>
                      {profile.phone ?? '-'}
                    </p>
                    <p className="sm:col-span-2">
                      <span className="text-muted-foreground">Email: </span>
                      {profile.email ?? '-'}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="size-4" aria-hidden="true" />
                  Guardians
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                {accountNotice ? (
                  <p role="status" className="rounded-md bg-muted px-3 py-2">
                    {accountNotice}
                  </p>
                ) : null}
                {guardians.length === 0 ? (
                  <p className="text-muted-foreground">No guardian is linked yet.</p>
                ) : (
                  guardians.map((guardian) => {
                    const showError =
                      createGuardianAccount.isError &&
                      createGuardianAccount.variables?.guardianId === guardian.id;
                    return (
                      <div key={guardian.id} className="rounded-md border border-border p-3">
                        <p className="font-medium">
                          {guardian.firstName} {guardian.lastName}
                          {guardian.isPrimary ? (
                            <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                              primary
                            </span>
                          ) : null}
                        </p>
                        <p className="text-muted-foreground">
                          {[guardian.relationship, guardian.phone, guardian.email]
                            .filter(Boolean)
                            .join(' · ') || 'No contact details'}
                        </p>

                        {guardian.userId ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                              Parent login linked
                            </span>
                            <Button
                              variant="ghost"
                              onClick={() => resetGuardianPassword.mutate(guardian.userId!)}
                              loading={resetGuardianPassword.isPending}
                            >
                              Reset password
                            </Button>
                          </div>
                        ) : (
                          <form
                            className="mt-2 flex flex-wrap items-start gap-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              setAccountNotice(null);
                              createGuardianAccount.mutate({
                                guardianId: guardian.id,
                                email:
                                  guardianEmails[guardian.id] ?? guardian.email ?? '',
                              });
                            }}
                          >
                            <div className="flex min-w-48 flex-1 flex-col gap-1">
                              <label
                                className="text-xs font-medium"
                                htmlFor={`guardian-email-${guardian.id}`}
                              >
                                Parent login email
                              </label>
                              <Input
                                id={`guardian-email-${guardian.id}`}
                                type="email"
                                required
                                value={guardianEmails[guardian.id] ?? guardian.email ?? ''}
                                onChange={(event) =>
                                  setGuardianEmails((current) => ({
                                    ...current,
                                    [guardian.id]: event.target.value,
                                  }))
                                }
                                aria-describedby={`guardian-help-${guardian.id}${
                                  showError ? ` guardian-error-${guardian.id}` : ''
                                }`}
                                aria-invalid={showError}
                              />
                              <p
                                id={`guardian-help-${guardian.id}`}
                                className="text-xs text-muted-foreground"
                              >
                                Creates a parent account and shows a temporary password once.
                              </p>
                              {showError ? (
                                <p
                                  id={`guardian-error-${guardian.id}`}
                                  role="alert"
                                  className="text-xs text-destructive"
                                >
                                  {createGuardianAccount.error instanceof Error
                                    ? createGuardianAccount.error.message
                                    : 'Could not create the login'}
                                </p>
                              ) : null}
                            </div>
                            <Button
                              type="submit"
                              variant="secondary"
                              loading={createGuardianAccount.isPending}
                            >
                              {createGuardianAccount.isPending ? 'Creating...' : 'Create login'}
                            </Button>
                          </form>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}

      {tab === 'Fees' ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              icon={<CreditCard className="size-4" aria-hidden="true" />}
              label="Expected"
              value={money(fees.summary.expected)}
            />
            <StatCard
              icon={<CreditCard className="size-4" aria-hidden="true" />}
              label="Paid"
              value={money(fees.summary.paid)}
            />
            <StatCard
              icon={<CreditCard className="size-4" aria-hidden="true" />}
              label="Balance"
              value={money(fees.summary.balance)}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Invoices</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Paid</TableHead>
                    <TableHead>Balance</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fees.invoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        No invoice for this term.
                      </TableCell>
                    </TableRow>
                  ) : (
                    fees.invoices.map((invoice) => (
                      <TableRow key={invoice.id}>
                        <TableCell className="font-mono text-xs">
                          {invoice.invoiceNumber}
                        </TableCell>
                        <TableCell>{money(invoice.totalKobo)}</TableCell>
                        <TableCell>{money(invoice.paidKobo)}</TableCell>
                        <TableCell>{money(invoice.balanceKobo)}</TableCell>
                        <TableCell>
                          <StatusBadge status={invoice.status} />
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
              <CardTitle>Payments</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fees.payments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        No payments recorded.
                      </TableCell>
                    </TableRow>
                  ) : (
                    fees.payments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell>
                          {new Date(payment.paidAt ?? payment.createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell>{money(payment.amountKobo)}</TableCell>
                        <TableCell className="capitalize">
                          {payment.method ?? payment.provider ?? '-'}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={payment.status} />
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
              <CardTitle>Discounts</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {discounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No discounts for this term.
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-border text-sm">
                  {discounts.map((discount) => (
                    <li key={discount.id} className="flex items-center justify-between gap-2 py-2">
                      <span>
                        {discount.name}
                        <span className="ml-2 text-muted-foreground">
                          {discount.type === 'percent'
                            ? `${discount.value}%`
                            : money(discount.value)}
                        </span>
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete discount ${discount.name}`}
                        onClick={() => removeDiscount.mutate(discount.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  addDiscount.mutate();
                }}
              >
                <Input
                  aria-label="Discount name"
                  placeholder="Scholarship, staff child..."
                  className="min-w-40 flex-1"
                  value={discountForm.name}
                  onChange={(event) =>
                    setDiscountForm({ ...discountForm, name: event.target.value })
                  }
                  required
                />
                <select
                  aria-label="Discount type"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={discountForm.type}
                  onChange={(event) =>
                    setDiscountForm({ ...discountForm, type: event.target.value })
                  }
                >
                  <option value="percent">Percent</option>
                  <option value="fixed">Fixed (Naira)</option>
                </select>
                <Input
                  aria-label="Discount value"
                  type="number"
                  min={1}
                  className="w-32"
                  placeholder={discountForm.type === 'percent' ? '%' : 'Naira'}
                  value={discountForm.value}
                  onChange={(event) =>
                    setDiscountForm({ ...discountForm, value: event.target.value })
                  }
                  required
                />
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={!statement.data?.term || !discountForm.name || !discountForm.value} loading={addDiscount.isPending}
                >
                  Add discount
                </Button>
              </form>
              {!statement.data?.term ? (
                <p className="text-xs text-muted-foreground">
                  Select a term above to add a discount.
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  onClick={() => reapplyDiscounts.mutate()}
                  disabled={!statement.data?.term} loading={reapplyDiscounts.isPending}
                >
                  {reapplyDiscounts.isPending
                    ? 'Reapplying...'
                    : 'Reapply to unpaid invoices'}
                </Button>
                {reapplyDiscounts.data ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    {reapplyDiscounts.data.updated} invoice(s) updated,{' '}
                    {reapplyDiscounts.data.skipped} skipped.
                  </p>
                ) : null}
                {reapplyDiscounts.error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {reapplyDiscounts.error instanceof Error
                      ? reapplyDiscounts.error.message
                      : 'Could not reapply'}
                  </p>
                ) : null}
              </div>
              {addDiscount.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {addDiscount.error instanceof Error
                    ? addDiscount.error.message
                    : 'Could not add the discount'}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'Attendance' ? (
        <Card>
          <CardHeader>
            <CardTitle>Attendance this term</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="font-heading text-3xl font-semibold">
              {attendance.rate === null ? 'No records' : `${attendance.rate}%`}
            </p>
            <p className="text-sm text-muted-foreground">
              {attendance.present} present (including late) of {attendance.total} recorded days.
            </p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(attendance.counts).map(([status, value]) => (
                <span
                  key={status}
                  className="rounded-full border border-border px-3 py-1 text-sm capitalize"
                >
                  {status}: <strong>{value}</strong>
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'Tests & Exams' ? (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Exams assigned to this class</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Exam</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Latest attempt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exams.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        No CBT exam is assigned to this class this term.
                      </TableCell>
                    </TableRow>
                  ) : (
                    exams.map((exam) => (
                      <TableRow key={exam.examId}>
                        <TableCell className="font-medium">{exam.title}</TableCell>
                        <TableCell>{exam.subjectName}</TableCell>
                        <TableCell className="capitalize">{exam.kind}</TableCell>
                        <TableCell className="capitalize">{exam.examStatus}</TableCell>
                        <TableCell>
                          {exam.latestAttempt
                            ? `${exam.latestAttempt.score ?? '-'} / ${exam.latestAttempt.maxScore ?? '-'} (${exam.latestAttempt.status})`
                            : 'Not taken on the platform'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              <p className="mt-3 text-xs text-muted-foreground">
                A test not taken online can be recorded as a paper score on the Assessments
                page. CBT scores are marked and locked automatically.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Score sheet</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {subjectIds.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No scores recorded this term yet.
                </p>
              ) : (
                subjectIds.map((subjectId) => {
                  const rows = scoresBySubject.get(subjectId) ?? [];
                  const recorded = rows.length;
                  return (
                    <div key={subjectId} className="rounded-md border border-border">
                      <div className="flex items-center justify-between border-b border-border px-3 py-2">
                        <p className="font-medium">{rows[0]?.subjectName}</p>
                        <p className="text-xs text-muted-foreground">
                          {recorded} of {assessmentTypes.length} components recorded
                        </p>
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Component</TableHead>
                            <TableHead>Max</TableHead>
                            <TableHead>Score</TableHead>
                            <TableHead>Source</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {assessmentTypes.map((type) => {
                            const entry = rows.find(
                              (row) => row.assessmentTypeId === type.id,
                            );
                            return (
                              <TableRow key={type.id}>
                                <TableCell>{type.name}</TableCell>
                                <TableCell>{type.maxScore}</TableCell>
                                <TableCell className="font-mono">
                                  {entry ? entry.score : 'Not recorded'}
                                </TableCell>
                                <TableCell>
                                  {entry ? (
                                    <span
                                      className={cn(
                                        'rounded-full px-2 py-0.5 text-xs font-medium',
                                        entry.source === 'cbt'
                                          ? 'bg-primary/10 text-primary'
                                          : 'bg-muted text-muted-foreground',
                                      )}
                                    >
                                      {entry.source === 'cbt' ? 'CBT' : 'Paper / manual'}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">-</span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'Results' ? (
        result ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                icon={<GraduationCap className="size-4" aria-hidden="true" />}
                label="Total"
                value={result.total ?? '-'}
              />
              <StatCard
                icon={<GraduationCap className="size-4" aria-hidden="true" />}
                label="Average"
                value={result.average ?? '-'}
              />
              <StatCard
                icon={<GraduationCap className="size-4" aria-hidden="true" />}
                label="Position"
                value={result.position ? String(result.position) : '-'}
              />
              <StatCard
                icon={<FileText className="size-4" aria-hidden="true" />}
                label="Status"
                value={result.withheld ? 'withheld' : result.status}
                hint={result.incomplete ? 'Some components are missing' : undefined}
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Subject breakdown</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Subject</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Grade</TableHead>
                      <TableHead>Pos</TableHead>
                      <TableHead>CBT</TableHead>
                      <TableHead>Paper</TableHead>
                      <TableHead>Missing</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.subjectBreakdown.map((subject) => (
                      <TableRow key={subject.subjectId}>
                        <TableCell>{subject.subjectName}</TableCell>
                        <TableCell className="font-mono">{subject.total}</TableCell>
                        <TableCell>{subject.grade}</TableCell>
                        <TableCell>{subject.position ?? '-'}</TableCell>
                        <TableCell>{subject.cbtTotal ?? 0}</TableCell>
                        <TableCell>{subject.manualTotal ?? 0}</TableCell>
                        <TableCell
                          className={subject.missing ? 'text-destructive' : undefined}
                        >
                          {subject.missing ?? 0}
                          {subject.missing && profile.classId && data.term ? (
                            <Link
                              className="ml-2 text-xs text-primary underline"
                              to={`/admin/assessments?classId=${profile.classId}&subjectId=${subject.subjectId}&termId=${data.term.id}`}
                            >
                              Enter
                            </Link>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {result.incomplete ? (
                  <p className="text-sm text-destructive">
                    This result is incomplete: some assessment components have no score.
                    Enter the missing paper scores or run the CBT exams, then compute again.
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <Link to={`/results/${result.id}/report`}>
                    <Button variant="secondary">
                      <FileText className="size-4" aria-hidden="true" />
                      Open report card
                    </Button>
                  </Link>
                  <Link to="/admin/results">
                    <Button variant="ghost">Go to Results</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-muted-foreground">
                No result has been computed for this student this term yet.
              </p>
              <Link to="/admin/results">
                <Button variant="secondary">Compute results</Button>
              </Link>
            </CardContent>
          </Card>
        )
      ) : null}

      {tab === 'Documents' ? (
        <Card>
          <CardHeader>
            <CardTitle>Documents</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No documents yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border text-sm">
                {documents.map((document) => (
                  <li key={document.id} className="flex items-start justify-between gap-2 py-2">
                    <div>
                      <a
                        href={document.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline"
                      >
                        {document.title}
                      </a>
                      <p className="text-xs capitalize text-muted-foreground">
                        {document.kind.replaceAll('_', ' ')}
                        {document.notes ? ` · ${document.notes}` : ''}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${document.title}`}
                      onClick={() => removeDocument.mutate(document.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <form
              className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                addDocument.mutate();
              }}
            >
              <Input
                aria-label="Document title"
                placeholder="Title"
                value={documentForm.title}
                onChange={(event) =>
                  setDocumentForm({ ...documentForm, title: event.target.value })
                }
                required
              />
              <select
                aria-label="Document kind"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={documentForm.kind}
                onChange={(event) =>
                  setDocumentForm({ ...documentForm, kind: event.target.value })
                }
              >
                <option value="other">Other</option>
                <option value="photo">Photo</option>
                <option value="birth_certificate">Birth certificate</option>
                <option value="transcript">Transcript</option>
                <option value="medical">Medical</option>
                <option value="id_card">ID card</option>
              </select>
              <Input
                aria-label="Document URL"
                placeholder="https://..."
                className="sm:col-span-2"
                value={documentForm.url}
                onChange={(event) =>
                  setDocumentForm({ ...documentForm, url: event.target.value })
                }
                required
              />
              <Input
                aria-label="Document notes"
                placeholder="Notes (optional)"
                value={documentForm.notes}
                onChange={(event) =>
                  setDocumentForm({ ...documentForm, notes: event.target.value })
                }
              />
              <div className="flex items-center gap-2">
                <Button type="submit" loading={addDocument.isPending}>
                  {addDocument.isPending ? 'Saving...' : 'Add document'}
                </Button>
                {addDocument.error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {addDocument.error instanceof Error
                      ? addDocument.error.message
                      : 'Could not save'}
                  </p>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'Transfers' ? (
        <Card>
          <CardHeader>
            <CardTitle>Transfers</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {canWriteRecords ? (
              <form
                className="grid gap-3 sm:grid-cols-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  addTransfer.mutate();
                }}
              >
                <select
                  aria-label="Transfer direction"
                  className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                  value={transferForm.direction}
                  onChange={(event) =>
                    setTransferForm({
                      ...transferForm,
                      direction: event.target.value as 'in' | 'out',
                    })
                  }
                >
                  <option value="out">Transfer out</option>
                  <option value="in">Transfer in</option>
                </select>
                <Input
                  aria-label="Transfer date"
                  type="date"
                  value={transferForm.transferDate}
                  onChange={(event) =>
                    setTransferForm({ ...transferForm, transferDate: event.target.value })
                  }
                  required
                />
                <Input
                  aria-label="Other school"
                  placeholder="Other school (optional)"
                  value={transferForm.otherSchool}
                  onChange={(event) =>
                    setTransferForm({ ...transferForm, otherSchool: event.target.value })
                  }
                />
                <Input
                  aria-label="Transfer reason"
                  placeholder="Reason (optional)"
                  value={transferForm.reason}
                  onChange={(event) =>
                    setTransferForm({ ...transferForm, reason: event.target.value })
                  }
                />
                <textarea
                  aria-label="Transfer notes"
                  placeholder="Notes (optional)"
                  className="min-h-20 rounded-md border border-border bg-card p-3 text-sm sm:col-span-2"
                  value={transferForm.notes}
                  onChange={(event) =>
                    setTransferForm({ ...transferForm, notes: event.target.value })
                  }
                />
                <div className="sm:col-span-2">
                  <Button type="submit" loading={addTransfer.isPending}>
                    Add transfer record
                  </Button>
                  {addTransfer.error ? (
                    <p role="alert" className="mt-2 text-sm text-destructive">
                      {addTransfer.error instanceof Error
                        ? addTransfer.error.message
                        : 'Could not save the transfer'}
                    </p>
                  ) : null}
                </div>
              </form>
            ) : null}

            {(transfers.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No transfer records yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border text-sm">
                {(transfers.data ?? []).map((row) => (
                  <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                    <div>
                      <p className="font-medium">
                        {row.direction === 'in' ? 'Transfer in' : 'Transfer out'} ·{' '}
                        {row.transferDate}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[row.otherSchool, row.reason, row.notes]
                          .filter(Boolean)
                          .join(' · ') || '-'}
                      </p>
                    </div>
                    {canWriteRecords ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Delete transfer record"
                        onClick={() => removeTransfer.mutate(row.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === 'Health' ? (
        <div className="flex flex-col gap-6">
          {healthRecords.data?.profile?.medicalAlert ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"
            >
              <strong className="text-destructive">Medical alert: </strong>
              {healthRecords.data.profile.medicalAlert}
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Health record</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {healthRecords.isLoading ? (
                <p className="text-sm text-muted-foreground">Loading health record...</p>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {HEALTH_FIELDS.map((key) => (
                      <div key={key} className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium" htmlFor={`health-${key}`}>
                          {HEALTH_LABELS[key]}
                        </label>
                        <Input
                          id={`health-${key}`}
                          value={healthValue(key)}
                          disabled={!canWriteHealth}
                          onChange={(event) =>
                            setHealthEdits({ ...healthEdits, [key]: event.target.value })
                          }
                        />
                      </div>
                    ))}
                  </div>
                  {canWriteHealth ? (
                    <div>
                      <Button onClick={() => saveHealth.mutate()} loading={saveHealth.isPending}>
                        Save health record
                      </Button>
                      {saveHealth.error ? (
                        <p role="alert" className="mt-2 text-sm text-destructive">
                          Could not save the health record
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Immunisations</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {(healthRecords.data?.immunisations ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No immunisations recorded.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border text-sm">
                  {(healthRecords.data?.immunisations ?? []).map((row) => (
                    <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                      <div>
                        <p className="font-medium">{row.vaccine}</p>
                        <p className="text-xs text-muted-foreground">
                          {[row.dateGiven, row.notes].filter(Boolean).join(' · ') || '-'}
                        </p>
                      </div>
                      {canWriteHealth ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${row.vaccine}`}
                          onClick={() => removeImmunisation.mutate(row.id)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}

              {canWriteHealth ? (
                <form
                  className="grid gap-2 sm:grid-cols-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    addImmunisation.mutate();
                  }}
                >
                  <Input
                    aria-label="Vaccine"
                    placeholder="Vaccine"
                    value={immunisationForm.vaccine}
                    onChange={(event) =>
                      setImmunisationForm({ ...immunisationForm, vaccine: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Date given"
                    type="date"
                    value={immunisationForm.dateGiven}
                    onChange={(event) =>
                      setImmunisationForm({ ...immunisationForm, dateGiven: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Immunisation notes"
                    placeholder="Notes"
                    className="sm:col-span-2"
                    value={immunisationForm.notes}
                    onChange={(event) =>
                      setImmunisationForm({ ...immunisationForm, notes: event.target.value })
                    }
                  />
                  <Button
                    type="submit"
                    className="sm:col-span-4"
                    disabled={!immunisationForm.vaccine}
                    loading={addImmunisation.isPending}
                  >
                    Add immunisation
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Medications</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {(healthRecords.data?.medications ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No medications recorded.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border text-sm">
                  {(healthRecords.data?.medications ?? []).map((row) => (
                    <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                      <div>
                        <p className="font-medium">
                          {row.name}
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            {row.active ? 'active' : 'stopped'}
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {[row.dosage, row.frequency, row.startDate, row.endDate, row.notes]
                            .filter(Boolean)
                            .join(' · ') || '-'}
                        </p>
                      </div>
                      {canWriteHealth ? (
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            onClick={() =>
                              toggleMedication.mutate({ rowId: row.id, active: !row.active })
                            }
                          >
                            {row.active ? 'Stop' : 'Restart'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${row.name}`}
                            onClick={() => removeMedication.mutate(row.id)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}

              {canWriteHealth ? (
                <form
                  className="grid gap-2 sm:grid-cols-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    addMedication.mutate();
                  }}
                >
                  <Input
                    aria-label="Medication name"
                    placeholder="Medication"
                    value={medicationForm.name}
                    onChange={(event) =>
                      setMedicationForm({ ...medicationForm, name: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Dosage"
                    placeholder="Dosage"
                    value={medicationForm.dosage}
                    onChange={(event) =>
                      setMedicationForm({ ...medicationForm, dosage: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Frequency"
                    placeholder="Frequency"
                    value={medicationForm.frequency}
                    onChange={(event) =>
                      setMedicationForm({ ...medicationForm, frequency: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Start date"
                    type="date"
                    value={medicationForm.startDate}
                    onChange={(event) =>
                      setMedicationForm({ ...medicationForm, startDate: event.target.value })
                    }
                  />
                  <Input
                    aria-label="End date"
                    type="date"
                    value={medicationForm.endDate}
                    onChange={(event) =>
                      setMedicationForm({ ...medicationForm, endDate: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Medication notes"
                    placeholder="Notes"
                    value={medicationForm.notes}
                    onChange={(event) =>
                      setMedicationForm({ ...medicationForm, notes: event.target.value })
                    }
                  />
                  <Button
                    type="submit"
                    className="sm:col-span-3"
                    disabled={!medicationForm.name}
                    loading={addMedication.isPending}
                  >
                    Add medication
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'Support' ? (
        <div className="flex flex-col gap-4">
          {support.error ? (
            <p role="alert" className="text-sm text-destructive">
              {support.error instanceof Error ? support.error.message : 'Could not save'}
            </p>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Behaviour</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                {behaviour.length === 0 ? (
                  <p className="text-muted-foreground">No behaviour records.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {behaviour.map((row) => (
                      <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                        <div>
                          <p className="font-medium capitalize">
                            {row.type}
                            {row.category ? ` · ${row.category}` : ''}{' '}
                            <span className="text-xs text-muted-foreground">({row.points} pts)</span>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {row.occurredAt} · {row.description}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Delete behaviour record"
                          onClick={() =>
                            support.mutate({
                              path: `/api/support/behaviour/${row.id}`,
                              method: 'DELETE',
                            })
                          }
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  className="grid gap-2 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    support.mutate({
                      path: '/api/support/behaviour',
                      method: 'POST',
                      body: {
                        studentId: profile.id,
                        type: behaviourForm.type,
                        ...(behaviourForm.category ? { category: behaviourForm.category } : {}),
                        points: Number(behaviourForm.points) || 0,
                        description: behaviourForm.description,
                        occurredAt: behaviourForm.occurredAt,
                      },
                    });
                  }}
                >
                  <select
                    aria-label="Behaviour type"
                    className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                    value={behaviourForm.type}
                    onChange={(event) =>
                      setBehaviourForm({ ...behaviourForm, type: event.target.value })
                    }
                  >
                    <option value="incident">Incident</option>
                    <option value="merit">Merit</option>
                    <option value="demerit">Demerit</option>
                  </select>
                  <Input
                    aria-label="Behaviour category"
                    placeholder="Category"
                    value={behaviourForm.category}
                    onChange={(event) =>
                      setBehaviourForm({ ...behaviourForm, category: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Behaviour points"
                    type="number"
                    placeholder="Points"
                    value={behaviourForm.points}
                    onChange={(event) =>
                      setBehaviourForm({ ...behaviourForm, points: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Behaviour date"
                    type="date"
                    value={behaviourForm.occurredAt}
                    onChange={(event) =>
                      setBehaviourForm({ ...behaviourForm, occurredAt: event.target.value })
                    }
                  />
                  <textarea
                    aria-label="Behaviour description"
                    className="min-h-16 rounded-md border border-border bg-card p-3 text-sm sm:col-span-2"
                    placeholder="What happened?"
                    value={behaviourForm.description}
                    onChange={(event) =>
                      setBehaviourForm({ ...behaviourForm, description: event.target.value })
                    }
                    required
                  />
                  <Button type="submit" variant="secondary" className="sm:col-span-2">
                    Add behaviour record
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Health</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                {health.length === 0 ? (
                  <p className="text-muted-foreground">No clinic visits.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {health.map((row) => (
                      <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                        <div>
                          <p className="font-medium">{row.complaint}</p>
                          <p className="text-xs text-muted-foreground">
                            {row.visitedAt}
                            {row.treatment ? ` · ${row.treatment}` : ''}
                            {row.temperature ? ` · ${row.temperature}` : ''}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Delete health visit"
                          onClick={() =>
                            support.mutate({
                              path: `/api/support/health/${row.id}`,
                              method: 'DELETE',
                            })
                          }
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  className="grid gap-2 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    support.mutate({
                      path: '/api/support/health',
                      method: 'POST',
                      body: {
                        studentId: profile.id,
                        complaint: healthForm.complaint,
                        ...(healthForm.treatment ? { treatment: healthForm.treatment } : {}),
                        ...(healthForm.temperature ? { temperature: healthForm.temperature } : {}),
                        visitedAt: healthForm.visitedAt,
                      },
                    });
                  }}
                >
                  <Input
                    aria-label="Health complaint"
                    placeholder="Complaint"
                    className="sm:col-span-2"
                    value={healthForm.complaint}
                    onChange={(event) =>
                      setHealthForm({ ...healthForm, complaint: event.target.value })
                    }
                    required
                  />
                  <Input
                    aria-label="Health treatment"
                    placeholder="Treatment"
                    value={healthForm.treatment}
                    onChange={(event) =>
                      setHealthForm({ ...healthForm, treatment: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Health temperature"
                    placeholder="Temperature"
                    value={healthForm.temperature}
                    onChange={(event) =>
                      setHealthForm({ ...healthForm, temperature: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Health date"
                    type="date"
                    value={healthForm.visitedAt}
                    onChange={(event) =>
                      setHealthForm({ ...healthForm, visitedAt: event.target.value })
                    }
                  />
                  <Button type="submit" variant="secondary">
                    Add visit
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Counselling</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                {counselling.length === 0 ? (
                  <p className="text-muted-foreground">No counselling sessions.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {counselling.map((row) => (
                      <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                        <div>
                          <p className="font-medium">{row.topic}</p>
                          <p className="text-xs text-muted-foreground">
                            {row.sessionAt}
                            {row.notes ? ` · ${row.notes}` : ''}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Delete counselling session"
                          onClick={() =>
                            support.mutate({
                              path: `/api/support/counselling/${row.id}`,
                              method: 'DELETE',
                            })
                          }
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  className="grid gap-2 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    support.mutate({
                      path: '/api/support/counselling',
                      method: 'POST',
                      body: {
                        studentId: profile.id,
                        topic: counsellingForm.topic,
                        ...(counsellingForm.notes ? { notes: counsellingForm.notes } : {}),
                        sessionAt: counsellingForm.sessionAt,
                      },
                    });
                  }}
                >
                  <Input
                    aria-label="Counselling topic"
                    placeholder="Topic"
                    value={counsellingForm.topic}
                    onChange={(event) =>
                      setCounsellingForm({ ...counsellingForm, topic: event.target.value })
                    }
                    required
                  />
                  <Input
                    aria-label="Counselling date"
                    type="date"
                    value={counsellingForm.sessionAt}
                    onChange={(event) =>
                      setCounsellingForm({ ...counsellingForm, sessionAt: event.target.value })
                    }
                  />
                  <textarea
                    aria-label="Counselling notes"
                    className="min-h-16 rounded-md border border-border bg-card p-3 text-sm sm:col-span-2"
                    placeholder="Notes"
                    value={counsellingForm.notes}
                    onChange={(event) =>
                      setCounsellingForm({ ...counsellingForm, notes: event.target.value })
                    }
                  />
                  <Button type="submit" variant="secondary" className="sm:col-span-2">
                    Add session
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Support plans</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                {supportPlans.length === 0 ? (
                  <p className="text-muted-foreground">No support plans.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {supportPlans.map((row) => (
                      <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                        <div>
                          <p className="font-medium">
                            {row.title}{' '}
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">
                              {row.status}
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {[row.category, row.goals, row.reviewDate ? `review ${row.reviewDate}` : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            onClick={() =>
                              support.mutate({
                                path: `/api/support/plans/${row.id}`,
                                method: 'PATCH',
                                body: { status: row.status === 'active' ? 'closed' : 'active' },
                              })
                            }
                          >
                            {row.status === 'active' ? 'Close' : 'Reopen'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Delete support plan"
                            onClick={() =>
                              support.mutate({
                                path: `/api/support/plans/${row.id}`,
                                method: 'DELETE',
                              })
                            }
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  className="grid gap-2 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    support.mutate({
                      path: '/api/support/plans',
                      method: 'POST',
                      body: {
                        studentId: profile.id,
                        title: planForm.title,
                        ...(planForm.category ? { category: planForm.category } : {}),
                        ...(planForm.goals ? { goals: planForm.goals } : {}),
                        ...(planForm.accommodations
                          ? { accommodations: planForm.accommodations }
                          : {}),
                        ...(planForm.reviewDate ? { reviewDate: planForm.reviewDate } : {}),
                      },
                    });
                  }}
                >
                  <Input
                    aria-label="Plan title"
                    placeholder="Plan title"
                    value={planForm.title}
                    onChange={(event) => setPlanForm({ ...planForm, title: event.target.value })}
                    required
                  />
                  <Input
                    aria-label="Plan category"
                    placeholder="Category (e.g. reading support)"
                    value={planForm.category}
                    onChange={(event) =>
                      setPlanForm({ ...planForm, category: event.target.value })
                    }
                  />
                  <Input
                    aria-label="Plan goals"
                    placeholder="Goals"
                    value={planForm.goals}
                    onChange={(event) => setPlanForm({ ...planForm, goals: event.target.value })}
                  />
                  <Input
                    aria-label="Plan review date"
                    type="date"
                    value={planForm.reviewDate}
                    onChange={(event) =>
                      setPlanForm({ ...planForm, reviewDate: event.target.value })
                    }
                  />
                  <textarea
                    aria-label="Plan accommodations"
                    className="min-h-16 rounded-md border border-border bg-card p-3 text-sm sm:col-span-2"
                    placeholder="Accommodations"
                    value={planForm.accommodations}
                    onChange={(event) =>
                      setPlanForm({ ...planForm, accommodations: event.target.value })
                    }
                  />
                  <Button type="submit" variant="secondary" className="sm:col-span-2">
                    Add support plan
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
