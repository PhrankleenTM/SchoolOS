import { Download } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

const ENTITIES = [
  { key: 'students', label: 'Students' },
  { key: 'guardians', label: 'Guardians' },
  { key: 'staff', label: 'Staff' },
  { key: 'users', label: 'User accounts' },
  { key: 'classes', label: 'Classes' },
  { key: 'subjects', label: 'Subjects' },
  { key: 'terms', label: 'Terms' },
  { key: 'invoices', label: 'Invoices' },
  { key: 'payments', label: 'Payments' },
  { key: 'scores', label: 'Scores' },
  { key: 'results', label: 'Results' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'assignments', label: 'Assignments' },
  { key: 'audit_logs', label: 'Audit log' },
];

export function ExportPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Export data</h1>
        <p className="text-muted-foreground">
          Download your school's records as CSV. Each file is limited to 50,000 rows.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Portability</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ENTITIES.map((entity) => (
              <Button
                key={entity.key}
                variant="secondary"
                className="justify-start"
                onClick={() => {
                  window.location.href = `/api/export/${entity.key}`;
                }}
              >
                <Download className="size-4" aria-hidden="true" />
                {entity.label}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            These files contain personal data. Store them securely and delete them when
            they are no longer needed.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
