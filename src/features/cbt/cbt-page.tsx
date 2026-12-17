import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ApiError, apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';

type Subject = { id: string; name: string };
type Bank = {
  id: string;
  name: string;
  subjectId: string;
  subjectName: string;
};
type Option = { id: string; label: string; text: string; isCorrect: boolean };
type Question = {
  id: string;
  type: 'mcq_single' | 'mcq_multi' | 'true_false' | 'short_answer';
  text: string;
  marks: number;
  options: Option[];
};

type DraftOption = { label: string; text: string; isCorrect: boolean };

const typeLabels: Record<Question['type'], string> = {
  mcq_single: 'Multiple choice',
  mcq_multi: 'Multiple choice (multi)',
  true_false: 'True / false',
  short_answer: 'Short answer',
};

export function CbtPage() {
  const queryClient = useQueryClient();
  const [selectedBankId, setSelectedBankId] = useState('');
  const [bankSubjectId, setBankSubjectId] = useState('');
  const [bankName, setBankName] = useState('');
  const [questionType, setQuestionType] = useState<Question['type']>('mcq_single');
  const [questionText, setQuestionText] = useState('');
  const [marks, setMarks] = useState('1');
  const [draftOptions, setDraftOptions] = useState<DraftOption[]>([
    { label: 'A', text: '', isCorrect: true },
    { label: 'B', text: '', isCorrect: false },
  ]);
  const [bankCsv, setBankCsv] = useState('');
  const [bankNotice, setBankNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const banks = useQuery({
    queryKey: ['cbt-banks'],
    queryFn: () => apiFetch<Bank[]>('/api/cbt/banks'),
  });
  const questions = useQuery({
    queryKey: ['cbt-questions', selectedBankId],
    queryFn: () => apiFetch<Question[]>(`/api/cbt/questions?bankId=${selectedBankId}`),
    enabled: Boolean(selectedBankId),
  });

  const createBank = useMutation({
    mutationFn: () =>
      apiFetch<Bank>('/api/cbt/banks', {
        method: 'POST',
        body: JSON.stringify({ subjectId: bankSubjectId, name: bankName }),
      }),
    onSuccess: (bank) => {
      setBankName('');
      setSelectedBankId(bank.id);
      queryClient.invalidateQueries({ queryKey: ['cbt-banks'] });
    },
  });

  const deleteBank = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/cbt/banks/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setSelectedBankId('');
      queryClient.invalidateQueries({ queryKey: ['cbt-banks'] });
    },
  });

  const createQuestion = useMutation({
    mutationFn: () =>
      apiFetch('/api/cbt/questions', {
        method: 'POST',
        body: JSON.stringify({
          bankId: selectedBankId,
          type: questionType,
          text: questionText,
          marks: Number(marks),
          options: questionType === 'short_answer' ? undefined : draftOptions,
        }),
      }),
    onSuccess: () => {
      setQuestionText('');
      setMarks('1');
      setDraftOptions([
        { label: 'A', text: '', isCorrect: true },
        { label: 'B', text: '', isCorrect: false },
      ]);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['cbt-questions', selectedBankId] });
    },
    onError: (cause) => {
      setError(cause instanceof ApiError ? cause.message : 'Could not save the question');
    },
  });

  const deleteQuestion = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/cbt/questions/${id}`, { method: 'DELETE' }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['cbt-questions', selectedBankId] }),
  });

  const importQuestions = useMutation({
    mutationFn: () =>
      apiFetch<{ imported: number }>(
        `/api/cbt/banks/${selectedBankId}/questions/import`,
        { method: 'POST', body: JSON.stringify({ csv: bankCsv }) },
      ),
    onSuccess: (data) => {
      setBankNotice(`${data.imported} question(s) imported.`);
      setBankCsv('');
      queryClient.invalidateQueries({ queryKey: ['cbt-questions', selectedBankId] });
    },
  });

  const selectedBank = banks.data?.find((bank) => bank.id === selectedBankId);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">CBT exams</h1>
        <p className="text-muted-foreground">
          Create an exam for a class, import the questions once, and students see it in
          their portal.
        </p>
      </div>

      <ExamsCard bankId={selectedBankId} />

      <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Question library (optional)</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                createBank.mutate();
              }}
            >
              <select
                aria-label="Subject for bank"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={bankSubjectId}
                onChange={(event) => setBankSubjectId(event.target.value)}
                required
              >
                <option value="">Select subject</option>
                {(subjects.data ?? []).map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
              <Input
                aria-label="Bank name"
                placeholder="Bank name"
                value={bankName}
                onChange={(event) => setBankName(event.target.value)}
                required
              />
              <Button type="submit" disabled={createBank.isPending}>
                <Plus className="size-4" aria-hidden="true" />
                Create bank
              </Button>
            </form>

            <ErrorText error={createBank.error ?? deleteBank.error} />

            <ul className="flex flex-col gap-1">
              {(banks.data ?? []).length === 0 ? (
                <li className="text-sm text-muted-foreground">No banks yet</li>
              ) : (
                banks.data?.map((bank) => (
                  <li key={bank.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedBankId(bank.id)}
                      className={cn(
                        'min-h-11 flex-1 rounded-md px-3 text-left text-sm',
                        bank.id === selectedBankId
                          ? 'bg-primary text-on-primary'
                          : 'text-muted-foreground hover:bg-muted',
                      )}
                    >
                      <span className="block font-medium">{bank.name}</span>
                      <span className="block text-xs opacity-80">{bank.subjectName}</span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete bank ${bank.name}`}
                      onClick={() => deleteBank.mutate(bank.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))
              )}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {selectedBank ? `Questions in ${selectedBank.name}` : 'Questions'}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {!selectedBankId ? (
              <p className="text-sm text-muted-foreground">Select or create a bank first.</p>
            ) : (
              <>
                <div className="flex flex-col gap-2 rounded-md border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">Import questions (CSV)</p>
                    <a
                      className="text-sm text-primary underline"
                      href="/api/cbt/questions/import/template"
                      download
                    >
                      Download template
                    </a>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Columns: question, type, marks, optionA to optionE, correct.
                  </p>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    aria-label="Question CSV file for the library"
                    className="text-sm file:mr-3 file:inline-flex file:h-11 file:cursor-pointer file:items-center file:rounded-md file:border file:border-border file:bg-card file:px-4 file:text-sm file:font-medium file:text-card-foreground hover:file:bg-muted"
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      if (file) setBankCsv(await file.text());
                    }}
                  />
                  <textarea
                    aria-label="Questions CSV for the library"
                    className="min-h-24 w-full rounded-md border border-border bg-card p-3 font-mono text-xs"
                    placeholder="question,type,marks,optionA,optionB,optionC,optionD,optionE,correct"
                    value={bankCsv}
                    onChange={(event) => setBankCsv(event.target.value)}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setBankNotice(null);
                        importQuestions.mutate();
                      }}
                      disabled={!bankCsv.trim() || importQuestions.isPending}
                    >
                      {importQuestions.isPending ? 'Importing...' : 'Import questions'}
                    </Button>
                    {bankNotice ? (
                      <p role="status" className="text-sm text-muted-foreground">
                        {bankNotice}
                      </p>
                    ) : null}
                  </div>
                  <ErrorText error={importQuestions.error} />
                  {importQuestions.error instanceof ApiError &&
                  Array.isArray(
                    (
                      importQuestions.error.details as {
                        errors?: { row: number; message: string }[];
                      }
                    )?.errors,
                  ) ? (
                    <ul className="list-disc pl-5 text-sm text-destructive">
                      {(
                        importQuestions.error.details as {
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

                <p className="text-sm font-medium">Or add one question at a time</p>

                <form
                  className="flex flex-col gap-3 rounded-md border border-border p-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    createQuestion.mutate();
                  }}
                >
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Question type"
                      className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                      value={questionType}
                      onChange={(event) =>
                        setQuestionType(event.target.value as Question['type'])
                      }
                    >
                      {Object.entries(typeLabels).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <Input
                      aria-label="Marks"
                      type="number"
                      min={1}
                      className="w-24"
                      value={marks}
                      onChange={(event) => setMarks(event.target.value)}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium" htmlFor="question-text">
                      Question
                    </label>
                    <textarea
                      id="question-text"
                      className="min-h-20 w-full rounded-md border border-border bg-card p-3 text-sm"
                      value={questionText}
                      onChange={(event) => setQuestionText(event.target.value)}
                      required
                    />
                  </div>

                  {questionType !== 'short_answer' ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-sm font-medium">Options</p>
                      {draftOptions.map((option, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <span className="w-6 text-center font-mono text-sm">{option.label}</span>
                          <Input
                            aria-label={`Option ${option.label} text`}
                            placeholder="Option text"
                            value={option.text}
                            onChange={(event) => {
                              const next = [...draftOptions];
                              next[index] = { ...option, text: event.target.value };
                              setDraftOptions(next);
                            }}
                            required
                          />
                          <label className="flex min-h-11 items-center gap-1 text-xs">
                            <input
                              type={questionType === 'mcq_multi' ? 'checkbox' : 'radio'}
                              name="correct-option"
                              checked={option.isCorrect}
                              onChange={(event) => {
                                const next = draftOptions.map((row, position) =>
                                  questionType === 'mcq_multi'
                                    ? position === index
                                      ? { ...row, isCorrect: event.target.checked }
                                      : row
                                    : { ...row, isCorrect: position === index },
                                );
                                setDraftOptions(next);
                              }}
                            />
                            Correct
                          </label>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove option ${option.label}`}
                            onClick={() =>
                              setDraftOptions(draftOptions.filter((_, position) => position !== index))
                            }
                            disabled={draftOptions.length <= 2}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setDraftOptions([
                            ...draftOptions,
                            {
                              label: String.fromCharCode(65 + draftOptions.length),
                              text: '',
                              isCorrect: false,
                            },
                          ])
                        }
                      >
                        <Plus className="size-4" aria-hidden="true" />
                        Add option
                      </Button>
                    </div>
                  ) : null}

                  <Button type="submit" disabled={createQuestion.isPending}>
                    {createQuestion.isPending ? 'Saving...' : 'Save question'}
                  </Button>
                  <ErrorText error={error ?? createQuestion.error} />
                </form>

                <ul className="flex flex-col gap-2">
                  {(questions.data ?? []).length === 0 ? (
                    <li className="text-sm text-muted-foreground">No questions yet</li>
                  ) : (
                    questions.data?.map((question, index) => (
                      <li
                        key={question.id}
                        className="rounded-md border border-border p-3 text-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium">
                            {index + 1}. {question.text}
                          </p>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Delete question"
                            onClick={() => deleteQuestion.mutate(question.id)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {typeLabels[question.type]} · {question.marks} mark
                          {question.marks === 1 ? '' : 's'}
                        </p>
                        {question.options.length > 0 ? (
                          <ul className="mt-2 flex flex-col gap-1">
                            {question.options.map((option) => (
                              <li
                                key={option.id}
                                className={cn(
                                  'rounded px-2 py-1',
                                  option.isCorrect
                                    ? 'bg-primary/10 font-medium text-primary'
                                    : 'text-muted-foreground',
                                )}
                              >
                                {option.label}. {option.text}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))
                  )}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type ExamRow = {
  id: string;
  title: string;
  kind: string;
  durationMinutes: number;
  status: string;
  resultsReleased: boolean;
  subjectName: string;
  questionCount: number;
};

type Term = { id: string; name: string; isCurrent: boolean };
type ClassLevelOption = { id: string; name: string };
type AssessmentType = { id: string; name: string; maxScore: number; isExam: boolean };
type ManualQuestion = {
  type: Question['type'];
  text: string;
  marks: number;
  options: DraftOption[];
};

function ExamsCard({ bankId }: { bankId: string }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [durationHours, setDurationHours] = useState('0');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [classLevelIds, setClassLevelIds] = useState<string[]>([]);
  const [questionIds, setQuestionIds] = useState<string[]>([]);
  const [openExamId, setOpenExamId] = useState<string | null>(null);
  const [csvText, setCsvText] = useState('');
  const [makeLive, setMakeLive] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [assessmentTypeId, setAssessmentTypeId] = useState('');
  const [manualQuestions, setManualQuestions] = useState<ManualQuestion[]>([]);
  const [draftType, setDraftType] = useState<Question['type']>('mcq_single');
  const [draftText, setDraftText] = useState('');
  const [draftMarks, setDraftMarks] = useState('1');
  const [draftOptions, setDraftOptions] = useState(['', '', '', '']);
  const [draftCorrect, setDraftCorrect] = useState('A');
  const [draftError, setDraftError] = useState<string | null>(null);

  const exams = useQuery({
    queryKey: ['cbt-exams'],
    queryFn: () => apiFetch<ExamRow[]>('/api/cbt/exams'),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => apiFetch<Subject[]>('/api/academics/subjects'),
  });
  const terms = useQuery({
    queryKey: ['terms'],
    queryFn: () => apiFetch<Term[]>('/api/academics/terms'),
  });
  const classLevels = useQuery({
    queryKey: ['class-levels'],
    queryFn: () => apiFetch<ClassLevelOption[]>('/api/academics/class-levels'),
  });
  const assessmentTypes = useQuery({
    queryKey: ['assessment-types'],
    queryFn: () => apiFetch<AssessmentType[]>('/api/assessments/types'),
  });
  const questions = useQuery({
    queryKey: ['cbt-questions', bankId],
    queryFn: () => apiFetch<Question[]>(`/api/cbt/questions?bankId=${bankId}`),
    enabled: Boolean(bankId),
  });
  const analytics = useQuery({
    queryKey: ['cbt-analytics', openExamId],
    queryFn: () =>
      apiFetch<{
        attempts: number;
        submitted: number;
        notTaken: number;
        averageScore: number | null;
        highest: number | null;
        lowest: number | null;
      }>(`/api/cbt/exams/${openExamId}/analytics`),
    enabled: Boolean(openExamId),
  });

  const effectiveTermId =
    termId || terms.data?.find((term) => term.isCurrent)?.id || terms.data?.[0]?.id || '';

  const durationTotal =
    Number(durationHours || 0) * 60 + Number(durationMinutes || 0);
  const durationInvalid = durationTotal < 5 || durationTotal > 240;

  const toggle = (values: string[], value: string, set: (next: string[]) => void) => {
    set(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  };

  const createExam = useMutation({
    mutationFn: async () => {
      const exam = await apiFetch<{ id: string }>('/api/cbt/exams', {
        method: 'POST',
        body: JSON.stringify({
          title,
          subjectId,
          termId: effectiveTermId,
          kind: assessmentTypes.data?.find((row) => row.id === assessmentTypeId)?.isExam
            ? 'exam'
            : 'test',
          durationMinutes: durationTotal,
          classLevelIds,
          questionIds,
          ...(assessmentTypeId ? { assessmentTypeId } : {}),
        }),
      });

      let imported = 0;
      if (csvText.trim()) {
        const result = await apiFetch<{ imported: number }>(
          `/api/cbt/exams/${exam.id}/questions/import`,
          { method: 'POST', body: JSON.stringify({ csv: csvText }) },
        );
        imported = result.imported;
      }

      for (const question of manualQuestions) {
        await apiFetch(`/api/cbt/exams/${exam.id}/questions`, {
          method: 'POST',
          body: JSON.stringify({
            type: question.type,
            text: question.text,
            marks: question.marks,
            ...(question.options.length > 0 ? { options: question.options } : {}),
          }),
        });
      }

      if (makeLive) {
        await apiFetch(`/api/cbt/exams/${exam.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'live' }),
        });
      }

      return {
        examId: exam.id,
        imported,
        manual: manualQuestions.length,
        live: makeLive,
      };
    },
    onSuccess: (result) => {
      const total = result.imported + result.manual;
      setNotice(
        `Exam created with ${total} question(s)${
          result.live ? ' and is live for the selected students' : ' as a draft'
        }.`,
      );
      setTitle('');
      setQuestionIds([]);
      setCsvText('');
      setManualQuestions([]);
      queryClient.invalidateQueries({ queryKey: ['cbt-exams'] });
      queryClient.invalidateQueries({ queryKey: ['cbt-banks'] });
      queryClient.invalidateQueries({ queryKey: ['cbt-questions'] });
    },
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/cbt/exams/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cbt-exams'] }),
  });

  const setRelease = useMutation({
    mutationFn: ({ id, resultsReleased }: { id: string; resultsReleased: boolean }) =>
      apiFetch(`/api/cbt/exams/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ resultsReleased }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cbt-exams'] }),
  });

  const addManualQuestion = () => {
    const options = draftOptions
      .map((text, index) => {
        const label = String.fromCharCode(65 + index);
        return {
          label,
          text: text.trim(),
          isCorrect: draftCorrect
            .toUpperCase()
            .split(/[,;|]/)
            .map((value) => value.trim())
            .includes(label),
        };
      })
      .filter((option) => option.text !== '');

    if (!draftText.trim()) {
      setDraftError('Question text is required.');
      return;
    }
    if (draftType !== 'short_answer') {
      if (options.length < 2) {
        setDraftError('Add at least 2 options.');
        return;
      }
      if (!options.some((option) => option.isCorrect)) {
        setDraftError('Mark at least one correct option, for example A.');
        return;
      }
      if (draftType !== 'mcq_multi' && options.filter((option) => option.isCorrect).length > 1) {
        setDraftError('Only multiple choice multi allows several correct answers.');
        return;
      }
    }

    setManualQuestions((current) => [
      ...current,
      {
        type: draftType,
        text: draftText.trim(),
        marks: Number(draftMarks) || 1,
        options: draftType === 'short_answer' ? [] : options,
      },
    ]);
    setDraftText('');
    setDraftMarks('1');
    setDraftOptions(['', '', '', '']);
    setDraftCorrect('A');
    setDraftError(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Exams</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <form
          className="flex flex-col gap-4 rounded-md border border-border p-4"
          onSubmit={(event) => {
            event.preventDefault();
            createExam.mutate();
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              aria-label="Exam title"
              placeholder="Exam title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
            <select
              aria-label="Exam subject"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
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
            <select
              aria-label="Exam term"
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
            <div className="flex items-end gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground" htmlFor="duration-hours">
                  Hours
                </label>
                <Input
                  id="duration-hours"
                  aria-label="Duration hours"
                  type="number"
                  min={0}
                  max={4}
                  className="w-20"
                  value={durationHours}
                  onChange={(event) => setDurationHours(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground" htmlFor="duration-minutes">
                  Minutes
                </label>
                <Input
                  id="duration-minutes"
                  aria-label="Duration minutes"
                  type="number"
                  min={0}
                  max={59}
                  className="w-20"
                  value={durationMinutes}
                  onChange={(event) => setDurationMinutes(event.target.value)}
                />
              </div>
            </div>
            <select
              aria-label="Assessment component"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={assessmentTypeId}
              onChange={(event) => setAssessmentTypeId(event.target.value)}
            >
              <option value="">Assessment component (optional)</option>
              {(assessmentTypes.data ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} {row.isExam ? '(exam)' : '(CA)'} · max {row.maxScore}
                </option>
              ))}
            </select>
            {durationInvalid ? (
              <p className="text-xs text-destructive sm:col-span-2">
                Duration must be between 5 minutes and 4 hours.
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-medium">
                Classes (every arm is included)
              </legend>
              {(classLevels.data ?? []).map((row) => (
                <label key={row.id} className="flex min-h-9 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={classLevelIds.includes(row.id)}
                    onChange={() => toggle(classLevelIds, row.id, setClassLevelIds)}
                  />
                  {row.name}
                </label>
              ))}
            </fieldset>

            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm font-medium">
                Questions from the selected library (optional)
              </legend>
              <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                {(questions.data ?? []).map((question, index) => (
                  <label key={question.id} className="flex min-h-9 items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={questionIds.includes(question.id)}
                      onChange={() => toggle(questionIds, question.id, setQuestionIds)}
                    />
                    <span>
                      {index + 1}. {question.text}
                    </span>
                  </label>
                ))}
                {bankId && (questions.data ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No questions in this bank</p>
                ) : null}
              </div>
            </fieldset>
          </div>

          <div className="flex flex-col gap-2 rounded-md border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Import questions (CSV)</p>
              <a
                className="text-sm text-primary underline"
                href="/api/cbt/questions/import/template"
                download
              >
                Download template
              </a>
            </div>
            <p className="text-xs text-muted-foreground">
              One row per question. Columns: question, type, marks, optionA to optionE,
              correct. You do not need to create a library first; imported questions are
              filed under the subject automatically.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="Question CSV file"
              className="text-sm file:mr-3 file:inline-flex file:h-11 file:cursor-pointer file:items-center file:rounded-md file:border file:border-border file:bg-card file:px-4 file:text-sm file:font-medium file:text-card-foreground hover:file:bg-muted"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (file) setCsvText(await file.text());
              }}
            />
            <label className="text-sm font-medium" htmlFor="question-csv">
              Or paste the CSV
            </label>
            <textarea
              id="question-csv"
              className="min-h-28 w-full rounded-md border border-border bg-card p-3 font-mono text-xs"
              placeholder="question,type,marks,optionA,optionB,optionC,optionD,optionE,correct"
              value={csvText}
              onChange={(event) => setCsvText(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-2 rounded-md border border-border p-3">
            <p className="text-sm font-medium">Or enter questions one at a time</p>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Manual question type"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={draftType}
                onChange={(event) => setDraftType(event.target.value as Question['type'])}
              >
                {Object.entries(typeLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <Input
                aria-label="Manual question marks"
                type="number"
                min={1}
                className="w-24"
                value={draftMarks}
                onChange={(event) => setDraftMarks(event.target.value)}
              />
            </div>
            <textarea
              aria-label="Manual question text"
              className="min-h-20 w-full rounded-md border border-border bg-card p-3 text-sm"
              placeholder="Question"
              value={draftText}
              onChange={(event) => setDraftText(event.target.value)}
            />
            {draftType !== 'short_answer' ? (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  {draftOptions.map((text, index) => (
                    <Input
                      key={index}
                      aria-label={`Option ${String.fromCharCode(65 + index)}`}
                      placeholder={`Option ${String.fromCharCode(65 + index)}`}
                      value={text}
                      onChange={(event) => {
                        const next = [...draftOptions];
                        next[index] = event.target.value;
                        setDraftOptions(next);
                      }}
                    />
                  ))}
                </div>
                <Input
                  aria-label="Correct option letters"
                  placeholder="Correct, e.g. A or A,C"
                  value={draftCorrect}
                  onChange={(event) => setDraftCorrect(event.target.value)}
                />
              </>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={addManualQuestion}>
                Add question
              </Button>
              {draftError ? (
                <p role="alert" className="text-sm text-destructive">
                  {draftError}
                </p>
              ) : null}
            </div>
            {manualQuestions.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {manualQuestions.map((question, index) => (
                  <li
                    key={index}
                    className="flex items-start justify-between gap-2 rounded-md border border-border p-2 text-sm"
                  >
                    <span>
                      {index + 1}. {question.text}
                      <span className="block text-xs text-muted-foreground">
                        {typeLabels[question.type]} · {question.marks} mark
                        {question.marks === 1 ? '' : 's'}
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove question ${index + 1}`}
                      onClick={() =>
                        setManualQuestions((current) =>
                          current.filter((_, position) => position !== index),
                        )
                      }
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={makeLive}
              onChange={(event) => setMakeLive(event.target.checked)}
            />
            Make live now (students in the selected classes will see it)
          </label>

          <Button
            type="submit"
            disabled={
              createExam.isPending ||
              !title ||
              !subjectId ||
              classLevelIds.length === 0 ||
              durationInvalid ||
              (questionIds.length === 0 && !csvText.trim() && manualQuestions.length === 0)
            }
          >
            <Plus className="size-4" aria-hidden="true" />
            {createExam.isPending ? 'Creating...' : 'Create exam'}
          </Button>
          <ErrorText error={createExam.error} />
          {createExam.error instanceof ApiError &&
          Array.isArray(
            (createExam.error.details as { errors?: { row: number; message: string }[] })
              ?.errors,
          ) ? (
            <ul className="list-disc pl-5 text-sm text-destructive">
              {(
                createExam.error.details as { errors: { row: number; message: string }[] }
              ).errors.map((item, index) => (
                <li key={index}>
                  Row {item.row}: {item.message}
                </li>
              ))}
            </ul>
          ) : null}
          {notice ? (
            <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm">
              {notice}
            </p>
          ) : null}
        </form>

        <ul className="flex flex-col gap-2">
          {(exams.data ?? []).length === 0 ? (
            <li className="text-sm text-muted-foreground">No exams yet</li>
          ) : (
            exams.data?.map((exam) => (
              <li key={exam.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{exam.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {exam.subjectName} · {exam.kind} · {exam.durationMinutes} min ·{' '}
                      {exam.questionCount} questions · {exam.status}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {exam.status !== 'live' ? (
                      <Button
                        variant="secondary"
                        onClick={() => setStatus.mutate({ id: exam.id, status: 'live' })}
                      >
                        Go live
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        onClick={() => setStatus.mutate({ id: exam.id, status: 'closed' })}
                      >
                        Close
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setRelease.mutate({
                          id: exam.id,
                          resultsReleased: !exam.resultsReleased,
                        })
                      }
                    >
                      {exam.resultsReleased ? 'Hide results' : 'Release results'}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setOpenExamId(openExamId === exam.id ? null : exam.id)}
                    >
                      Analytics
                    </Button>
                  </div>
                </div>
                {openExamId === exam.id && analytics.data ? (
                  <CbtAnalytics data={analytics.data} />
                ) : null}
              </li>
            ))
          )}
        </ul>
      </CardContent>
    </Card>
  );
}

function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Something went wrong'}
    </p>
  );
}

type AnalyticsData = {
  attempts: number;
  submitted: number;
  notTaken: number;
  averageScore: number | null;
  highest: number | null;
  lowest: number | null;
};

const OUTCOME_COLORS = [
  'var(--color-primary)',
  'var(--color-accent)',
  'var(--color-muted-foreground)',
];

function CbtAnalytics({ data }: { data: AnalyticsData }) {
  const inProgress = Math.max(0, data.attempts - data.submitted);
  const outcomes = [
    { name: 'Submitted', value: data.submitted },
    { name: 'In progress', value: inProgress },
    { name: 'Not taken', value: data.notTaken },
  ];
  const scores = [
    { name: 'Average', value: data.averageScore ?? 0 },
    { name: 'Highest', value: data.highest ?? 0 },
    { name: 'Lowest', value: data.lowest ?? 0 },
  ];

  if (data.attempts === 0) {
    return <p className="mt-2 text-xs text-muted-foreground">No attempts yet.</p>;
  }

  const outcomeLabel = outcomes.map((item) => `${item.name} ${item.value}`).join(', ');
  const scoreLabel = scores.map((item) => `${item.name} ${item.value}`).join(', ');

  return (
    <div className="mt-3 grid gap-4 rounded-md border border-border p-3 sm:grid-cols-2">
      <div>
        <p className="text-xs font-medium text-muted-foreground">Attempt outcomes</p>
        <div className="h-48" role="img" aria-label={`Attempt outcomes: ${outcomeLabel}`}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={outcomes}
                dataKey="value"
                nameKey="name"
                innerRadius={45}
                outerRadius={70}
                paddingAngle={2}
              >
                {outcomes.map((entry, index) => (
                  <Cell
                    key={entry.name}
                    fill={OUTCOME_COLORS[index % OUTCOME_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div>
        <p className="text-xs font-medium text-muted-foreground">Scores</p>
        <div className="h-48" role="img" aria-label={`Scores: ${scoreLabel}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={scores}>
              <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
              <Tooltip cursor={{ fill: 'transparent' }} />
              <Bar
                dataKey="value"
                fill="var(--color-primary)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <p className="text-xs text-muted-foreground sm:col-span-2">
        {data.attempts} attempts, {data.submitted} submitted, {data.notTaken} not taken ·
        average {data.averageScore ?? '-'}, highest {data.highest ?? '-'}, lowest{' '}
        {data.lowest ?? '-'}
      </p>
    </div>
  );
}
