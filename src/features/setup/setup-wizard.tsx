import { useMutation } from '@tanstack/react-query';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type InputHTMLAttributes } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { PasswordInput } from '../../components/ui/password-input';
import { ApiError, apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';
import { useSetupStatus } from './use-setup';

const DRAFT_KEY = 'schoolos.setup.draft';

type ClassRow = { level: string; arms: string };
type SubjectRow = { name: string; code: string };
type Draft = {
  school: { name: string; motto: string; address: string; phone: string; email: string };
  session: string;
  classes: ClassRow[];
  subjects: SubjectRow[];
  admin: { name: string; email: string; password: string };
};

const emptyDraft: Draft = {
  school: { name: '', motto: '', address: '', phone: '', email: '' },
  session: '2026/2027',
  classes: [{ level: 'JSS1', arms: 'A, B' }],
  subjects: [
    { name: 'Mathematics', code: 'MTH' },
    { name: 'English Language', code: 'ENG' },
  ],
  admin: { name: '', email: '', password: '' },
};

const steps = ['School', 'Academics', 'Administrator', 'Review'];

function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return emptyDraft;
    return { ...emptyDraft, ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    return emptyDraft;
  }
}

function Field({
  label,
  id,
  ...props
}: { label: string; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      {props.type === 'password' ? (
        <PasswordInput id={id} {...props} />
      ) : (
        <Input id={id} {...props} />
      )}
    </div>
  );
}

function validateStep(step: number, draft: Draft): string | null {
  if (step === 0) {
    if (draft.school.name.trim().length < 2) return 'School name is required';
    if (draft.school.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.school.email)) {
      return 'Enter a valid school email';
    }
  }
  if (step === 1) {
    if (draft.session.trim().length < 4) return 'Session name is required';
    if (draft.classes.some((row) => !row.level.trim() || !row.arms.trim())) {
      return 'Every class needs a level and at least one arm';
    }
    if (draft.subjects.some((row) => !row.name.trim() || !row.code.trim())) {
      return 'Every subject needs a name and code';
    }
  }
  if (step === 2) {
    if (draft.admin.name.trim().length < 2) return 'Admin name is required';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.admin.email)) return 'Enter a valid admin email';
    if (draft.admin.password.length < 8) return 'Password must be at least 8 characters';
  }
  return null;
}

export function SetupWizard() {
  const navigate = useNavigate();
  const { data: status, isLoading } = useSetupStatus();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);

  const submit = useMutation({
    mutationFn: () =>
      apiFetch<{ schoolId: string }>('/api/setup', {
        method: 'POST',
        body: JSON.stringify({
          school: {
            name: draft.school.name,
            motto: draft.school.motto || undefined,
            address: draft.school.address || undefined,
            phone: draft.school.phone || undefined,
            email: draft.school.email || undefined,
          },
          session: { name: draft.session },
          classes: draft.classes.map((row) => ({
            level: row.level,
            arms: row.arms
              .split(',')
              .map((arm) => arm.trim())
              .filter(Boolean),
          })),
          subjects: draft.subjects,
          admin: draft.admin,
        }),
      }),
    onSuccess: () => {
      localStorage.removeItem(DRAFT_KEY);
      navigate('/login', { replace: true });
    },
    onError: (cause) => {
      setError(cause instanceof ApiError ? cause.message : 'Setup failed');
    },
  });

  if (isLoading) {
    return <div className="grid min-h-screen place-items-center bg-background">Loading...</div>;
  }

  if (status?.mode === 'saas') {
    return (
      <CenterNotice
        title="Tenant creation is managed by the platform operator"
        description="In SaaS mode a Super Admin creates schools from the operator tools."
      />
    );
  }

  if (status && !status.needsSetup) {
    return (
      <CenterNotice
        title="Setup is already complete"
        description="This deployment is already configured. Sign in to continue."
      />
    );
  }

  const next = () => {
    const message = validateStep(step, draft);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setStep((current) => Math.min(current + 1, steps.length - 1));
  };

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-6">
          <h1 className="font-heading text-2xl font-semibold">Set up your school</h1>
          <p className="text-sm text-muted-foreground">
            Takes about 10 minutes. Your progress is saved in this browser.
          </p>
        </div>

        <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Setup progress">
          {steps.map((label, index) => (
            <li key={label} className="flex flex-col gap-1">
              <span
                className={cn(
                  'h-1.5 rounded-full',
                  index <= step ? 'bg-primary' : 'bg-muted',
                )}
              />
              <span
                className={cn(
                  'text-xs',
                  index === step ? 'font-medium text-foreground' : 'text-muted-foreground',
                )}
              >
                {label}
              </span>
            </li>
          ))}
        </ol>

        <Card>
          <CardHeader>
            <CardTitle>{steps[step]}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {step === 0 ? (
              <>
                <Field
                  label="School name"
                  id="school-name"
                  value={draft.school.name}
                  onChange={(event) =>
                    setDraft({ ...draft, school: { ...draft.school, name: event.target.value } })
                  }
                  required
                />
                <Field
                  label="Motto (optional)"
                  id="school-motto"
                  value={draft.school.motto}
                  onChange={(event) =>
                    setDraft({ ...draft, school: { ...draft.school, motto: event.target.value } })
                  }
                />
                <Field
                  label="Address (optional)"
                  id="school-address"
                  value={draft.school.address}
                  onChange={(event) =>
                    setDraft({ ...draft, school: { ...draft.school, address: event.target.value } })
                  }
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Phone (optional)"
                    id="school-phone"
                    value={draft.school.phone}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        school: { ...draft.school, phone: event.target.value },
                      })
                    }
                  />
                  <Field
                    label="Email (optional)"
                    id="school-email"
                    type="email"
                    value={draft.school.email}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        school: { ...draft.school, email: event.target.value },
                      })
                    }
                  />
                </div>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <Field
                  label="Academic session"
                  id="session-name"
                  value={draft.session}
                  onChange={(event) => setDraft({ ...draft, session: event.target.value })}
                  placeholder="2026/2027"
                />

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Classes</p>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          classes: [...draft.classes, { level: '', arms: 'A' }],
                        })
                      }
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      Add class
                    </Button>
                  </div>
                  {draft.classes.map((row, index) => (
                    <div key={index} className="flex gap-2">
                      <Input
                        aria-label={`Class level ${index + 1}`}
                        placeholder="JSS1"
                        value={row.level}
                        onChange={(event) => {
                          const classes = [...draft.classes];
                          classes[index] = { ...row, level: event.target.value };
                          setDraft({ ...draft, classes });
                        }}
                      />
                      <Input
                        aria-label={`Arms for class ${index + 1}`}
                        placeholder="A, B"
                        value={row.arms}
                        onChange={(event) => {
                          const classes = [...draft.classes];
                          classes[index] = { ...row, arms: event.target.value };
                          setDraft({ ...draft, classes });
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove class ${index + 1}`}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            classes: draft.classes.filter((_, position) => position !== index),
                          })
                        }
                      >
                        <Trash2 className="size-5" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Subjects</p>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setDraft({ ...draft, subjects: [...draft.subjects, { name: '', code: '' }] })
                      }
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      Add subject
                    </Button>
                  </div>
                  {draft.subjects.map((row, index) => (
                    <div key={index} className="flex gap-2">
                      <Input
                        aria-label={`Subject name ${index + 1}`}
                        placeholder="Mathematics"
                        value={row.name}
                        onChange={(event) => {
                          const subjects = [...draft.subjects];
                          subjects[index] = { ...row, name: event.target.value };
                          setDraft({ ...draft, subjects });
                        }}
                      />
                      <Input
                        aria-label={`Subject code ${index + 1}`}
                        placeholder="MTH"
                        value={row.code}
                        onChange={(event) => {
                          const subjects = [...draft.subjects];
                          subjects[index] = { ...row, code: event.target.value };
                          setDraft({ ...draft, subjects });
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove subject ${index + 1}`}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            subjects: draft.subjects.filter((_, position) => position !== index),
                          })
                        }
                      >
                        <Trash2 className="size-5" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>

                <p className="text-sm text-muted-foreground">
                  A WAEC grading scale and the Exam assessment type are created
                  automatically. CA components are created when you post an assignment
                  to CA (up to 40 points in total).
                </p>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <Field
                  label="Administrator name"
                  id="admin-name"
                  value={draft.admin.name}
                  onChange={(event) =>
                    setDraft({ ...draft, admin: { ...draft.admin, name: event.target.value } })
                  }
                />
                <Field
                  label="Administrator email"
                  id="admin-email"
                  type="email"
                  value={draft.admin.email}
                  onChange={(event) =>
                    setDraft({ ...draft, admin: { ...draft.admin, email: event.target.value } })
                  }
                />
                <Field
                  label="Password"
                  id="admin-password"
                  type="password"
                  autoComplete="new-password"
                  value={draft.admin.password}
                  onChange={(event) =>
                    setDraft({ ...draft, admin: { ...draft.admin, password: event.target.value } })
                  }
                />
              </>
            ) : null}

            {step === 3 ? (
              <dl className="grid gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">School</dt>
                  <dd className="font-medium">{draft.school.name}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Session</dt>
                  <dd className="font-medium">{draft.session}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Classes</dt>
                  <dd className="font-medium">
                    {draft.classes.map((row) => `${row.level} (${row.arms})`).join(', ')}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Subjects</dt>
                  <dd className="font-medium">{draft.subjects.map((row) => row.name).join(', ')}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Administrator</dt>
                  <dd className="font-medium">
                    {draft.admin.name} ({draft.admin.email})
                  </dd>
                </div>
              </dl>
            ) : null}

            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <div className="mt-2 flex items-center justify-between gap-3">
              <Button
                variant="ghost"
                onClick={() => {
                  setError(null);
                  setStep((current) => Math.max(current - 1, 0));
                }}
                disabled={step === 0}
              >
                Back
              </Button>

              {step < steps.length - 1 ? (
                <Button onClick={next}>Continue</Button>
              ) : (
                <Button onClick={() => submit.mutate()} loading={submit.isPending}>
                  <Check className="size-4" aria-hidden="true" />
                  {submit.isPending ? 'Creating school...' : 'Finish setup'}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already configured?{' '}
          <Link className="text-primary underline" to="/login">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}

function CenterNotice({ title, description }: { title: string; description: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-heading text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <Link className="mt-4 inline-block text-primary underline" to="/login">
          Go to sign in
        </Link>
      </div>
    </main>
  );
}
