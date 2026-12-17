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
import { apiFetch, errorMessage, naira, useStudentOptions } from './shared';

type Stop = { id: string; name: string; orderIndex: number };
type Route = {
  id: string;
  name: string;
  fareKobo: number;
  driverName: string | null;
  driverPhone: string | null;
  stops: Stop[];
  assigned: number;
};
type Assignment = {
  id: string;
  studentName: string;
  regNumber: string | null;
  routeName: string;
  stopName: string | null;
};

export function TransportTab() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [fare, setFare] = useState('');
  const [driverName, setDriverName] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [stopName, setStopName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [assignRouteId, setAssignRouteId] = useState('');
  const [assignStopId, setAssignStopId] = useState('');

  const routes = useQuery({
    queryKey: ['transport-routes'],
    queryFn: () => apiFetch<Route[]>('/api/operations/transport/routes'),
  });
  const assignments = useQuery({
    queryKey: ['transport-assignments'],
    queryFn: () => apiFetch<Assignment[]>('/api/operations/transport/assignments'),
  });
  const students = useStudentOptions();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['transport-routes'] });
    queryClient.invalidateQueries({ queryKey: ['transport-assignments'] });
  };

  const addRoute = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/transport/routes', {
        method: 'POST',
        body: JSON.stringify({
          name,
          ...(fare ? { fareKobo: Math.round(Number(fare) * 100) } : {}),
          ...(driverName ? { driverName } : {}),
        }),
      }),
    onSuccess: () => {
      setName('');
      setFare('');
      setDriverName('');
      refresh();
    },
  });

  const removeRoute = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/operations/transport/routes/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const addStop = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/transport/stops', {
        method: 'POST',
        body: JSON.stringify({ routeId: selectedRouteId, name: stopName }),
      }),
    onSuccess: () => {
      setStopName('');
      refresh();
    },
  });

  const removeStop = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/operations/transport/stops/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const assign = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/transport/assignments', {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          routeId: assignRouteId,
          ...(assignStopId ? { stopId: assignStopId } : {}),
        }),
      }),
    onSuccess: () => {
      setStudentId('');
      setAssignRouteId('');
      setAssignStopId('');
      refresh();
    },
  });

  const removeAssignment = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/operations/transport/assignments/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const selectedRoute = (routes.data ?? []).find((route) => route.id === selectedRouteId);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Routes</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              addRoute.mutate();
            }}
          >
            <Input
              aria-label="Route name"
              placeholder="Route name"
              className="min-w-40 flex-1"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <Input
              aria-label="Route fare in Naira"
              type="number"
              min={0}
              placeholder="Fare"
              className="w-28"
              value={fare}
              onChange={(event) => setFare(event.target.value)}
            />
            <Input
              aria-label="Driver name"
              placeholder="Driver"
              className="w-40"
              value={driverName}
              onChange={(event) => setDriverName(event.target.value)}
            />
            <Button type="submit" disabled={addRoute.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              Add route
            </Button>
          </form>
          {addRoute.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(addRoute.error)}
            </p>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Route</TableHead>
                <TableHead>Fare</TableHead>
                <TableHead>Driver</TableHead>
                <TableHead>Riders</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(routes.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No routes yet
                  </TableCell>
                </TableRow>
              ) : (
                routes.data?.map((route) => (
                  <TableRow key={route.id}>
                    <TableCell className="font-medium">{route.name}</TableCell>
                    <TableCell>{naira(route.fareKobo)}</TableCell>
                    <TableCell>{route.driverName ?? '-'}</TableCell>
                    <TableCell>{route.assigned}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setSelectedRouteId(selectedRouteId === route.id ? '' : route.id)
                        }
                      >
                        Stops ({route.stops.length})
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete route ${route.name}`}
                        onClick={() => removeRoute.mutate(route.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {selectedRoute ? (
        <Card>
          <CardHeader>
            <CardTitle>Stops on {selectedRoute.name}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addStop.mutate();
              }}
            >
              <Input
                aria-label="Stop name"
                placeholder="Stop name"
                className="min-w-40 flex-1"
                value={stopName}
                onChange={(event) => setStopName(event.target.value)}
                required
              />
              <Button type="submit" variant="secondary" disabled={addStop.isPending}>
                Add stop
              </Button>
            </form>
            <ul className="flex flex-col divide-y divide-border text-sm">
              {selectedRoute.stops.length === 0 ? (
                <li className="py-2 text-muted-foreground">No stops yet</li>
              ) : (
                selectedRoute.stops.map((stop) => (
                  <li key={stop.id} className="flex items-center justify-between gap-2 py-2">
                    <span>{stop.name}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete stop ${stop.name}`}
                      onClick={() => removeStop.mutate(stop.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))
              )}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Student transport</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              assign.mutate();
            }}
          >
            <select
              aria-label="Student for transport"
              className="h-11 min-w-40 rounded-md border border-border bg-card px-3 text-sm"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              required
            >
              <option value="">Student</option>
              {(students.data?.rows ?? []).map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Route for student"
              className="h-11 min-w-36 rounded-md border border-border bg-card px-3 text-sm"
              value={assignRouteId}
              onChange={(event) => {
                setAssignRouteId(event.target.value);
                setAssignStopId('');
              }}
              required
            >
              <option value="">Route</option>
              {(routes.data ?? []).map((route) => (
                <option key={route.id} value={route.id}>
                  {route.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Stop for student"
              className="h-11 min-w-32 rounded-md border border-border bg-card px-3 text-sm"
              value={assignStopId}
              onChange={(event) => setAssignStopId(event.target.value)}
            >
              <option value="">Stop (optional)</option>
              {(routes.data ?? [])
                .find((route) => route.id === assignRouteId)
                ?.stops.map((stop) => (
                  <option key={stop.id} value={stop.id}>
                    {stop.name}
                  </option>
                ))}
            </select>
            <Button type="submit" disabled={assign.isPending}>
              Assign
            </Button>
          </form>
          {assign.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(assign.error)}
            </p>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Route</TableHead>
                <TableHead>Stop</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(assignments.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    No student is on transport
                  </TableCell>
                </TableRow>
              ) : (
                assignments.data?.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.studentName}</TableCell>
                    <TableCell>{row.routeName}</TableCell>
                    <TableCell>{row.stopName ?? '-'}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove transport for ${row.studentName}`}
                        onClick={() => removeAssignment.mutate(row.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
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
