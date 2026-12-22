import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { PortalBack } from '../../components/portal-back';
import { apiFetch } from '../../lib/api';
import { usePortalContext } from '../../lib/portal';

type Material = {
  id: string;
  subjectName: string;
  termName: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  kind: string;
  creatorName: string | null;
  createdAt: string;
};

export function PortalMaterialsPage() {
  const { studentId, activeChild } = usePortalContext();
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-materials', studentId],
    queryFn: () =>
      apiFetch<{ materials: Material[] }>(
        `/api/materials/me${studentId ? `?studentId=${studentId}` : ''}`,
      ),
    enabled: Boolean(studentId),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (error || !data) {
    return (
      <div className="flex flex-col gap-4">
        <PortalBack />
        <h1 className="font-heading text-xl font-semibold">Materials</h1>
        <p className="text-sm text-muted-foreground">
          Materials are not available for this account.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PortalBack />
      <h1 className="font-heading text-xl font-semibold">
        {activeChild?.isSelf ? 'My materials' : `${activeChild?.name ?? 'Student'} -- materials`}
      </h1>

      {data.materials.length === 0 ? (
        <p className="text-sm text-muted-foreground">No materials have been shared yet.</p>
      ) : (
        data.materials.map((material) => (
          <Card key={material.id}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{material.title}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <p className="text-xs text-muted-foreground">
                {material.subjectName} · {material.termName} term · {material.kind}
                {material.creatorName ? ` · ${material.creatorName}` : ''}
              </p>
              {material.body ? (
                <p className="whitespace-pre-line text-muted-foreground">{material.body}</p>
              ) : null}
              {material.linkUrl ? (
                <a
                  href={material.linkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline"
                >
                  Open resource
                </a>
              ) : null}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
