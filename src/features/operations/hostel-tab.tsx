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
import { apiFetch, errorMessage, useStudentOptions } from './shared';

type Room = { id: string; name: string; capacity: number; occupied: number };
type Hostel = { id: string; name: string; gender: string | null; rooms: Room[] };
type Allocation = {
  id: string;
  studentName: string;
  regNumber: string | null;
  roomName: string;
  hostelName: string;
  bedNumber: string | null;
};

export function HostelTab() {
  const queryClient = useQueryClient();
  const [hostelName, setHostelName] = useState('');
  const [gender, setGender] = useState('');
  const [selectedHostelId, setSelectedHostelId] = useState('');
  const [roomName, setRoomName] = useState('');
  const [capacity, setCapacity] = useState('4');
  const [studentId, setStudentId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [bedNumber, setBedNumber] = useState('');

  const hostels = useQuery({
    queryKey: ['hostels'],
    queryFn: () => apiFetch<Hostel[]>('/api/operations/hostel/hostels'),
  });
  const allocations = useQuery({
    queryKey: ['hostel-allocations'],
    queryFn: () => apiFetch<Allocation[]>('/api/operations/hostel/allocations'),
  });
  const students = useStudentOptions();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['hostels'] });
    queryClient.invalidateQueries({ queryKey: ['hostel-allocations'] });
  };

  const addHostel = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/hostel/hostels', {
        method: 'POST',
        body: JSON.stringify({ name: hostelName, ...(gender ? { gender } : {}) }),
      }),
    onSuccess: () => {
      setHostelName('');
      setGender('');
      refresh();
    },
  });

  const removeHostel = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/operations/hostel/hostels/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const addRoom = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/hostel/rooms', {
        method: 'POST',
        body: JSON.stringify({
          hostelId: selectedHostelId,
          name: roomName,
          capacity: Number(capacity) || 4,
        }),
      }),
    onSuccess: () => {
      setRoomName('');
      refresh();
    },
  });

  const removeRoom = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/operations/hostel/rooms/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const allocate = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/hostel/allocations', {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          roomId,
          ...(bedNumber ? { bedNumber } : {}),
        }),
      }),
    onSuccess: () => {
      setStudentId('');
      setRoomId('');
      setBedNumber('');
      refresh();
    },
  });

  const removeAllocation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/operations/hostel/allocations/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const selectedHostel = (hostels.data ?? []).find((row) => row.id === selectedHostelId);
  const allRooms = (hostels.data ?? []).flatMap((hostel) =>
    hostel.rooms.map((room) => ({ ...room, hostelName: hostel.name })),
  );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Hostels</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              addHostel.mutate();
            }}
          >
            <Input
              aria-label="Hostel name"
              placeholder="Hostel name"
              className="min-w-40 flex-1"
              value={hostelName}
              onChange={(event) => setHostelName(event.target.value)}
              required
            />
            <select
              aria-label="Hostel gender"
              className="h-11 rounded-md border border-border bg-card px-3 text-sm"
              value={gender}
              onChange={(event) => setGender(event.target.value)}
            >
              <option value="">Mixed</option>
              <option value="male">Boys</option>
              <option value="female">Girls</option>
            </select>
            <Button type="submit" disabled={addHostel.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              Add hostel
            </Button>
          </form>
          {addHostel.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(addHostel.error)}
            </p>
          ) : null}

          <ul className="flex flex-col divide-y divide-border text-sm">
            {(hostels.data ?? []).length === 0 ? (
              <li className="py-2 text-muted-foreground">No hostels yet</li>
            ) : (
              hostels.data?.map((hostel) => (
                <li key={hostel.id} className="flex items-center justify-between gap-2 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedHostelId(selectedHostelId === hostel.id ? '' : hostel.id)
                    }
                    className="min-h-11 flex-1 text-left font-medium hover:underline"
                  >
                    {hostel.name}
                    <span className="ml-2 text-xs capitalize text-muted-foreground">
                      {hostel.gender ?? 'mixed'} · {hostel.rooms.length} rooms
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete hostel ${hostel.name}`}
                    onClick={() => removeHostel.mutate(hostel.id)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              ))
            )}
          </ul>
        </CardContent>
      </Card>

      {selectedHostel ? (
        <Card>
          <CardHeader>
            <CardTitle>Rooms in {selectedHostel.name}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addRoom.mutate();
              }}
            >
              <Input
                aria-label="Room name"
                placeholder="Room name"
                className="min-w-32 flex-1"
                value={roomName}
                onChange={(event) => setRoomName(event.target.value)}
                required
              />
              <Input
                aria-label="Room capacity"
                type="number"
                min={1}
                className="w-28"
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
              />
              <Button type="submit" variant="secondary" disabled={addRoom.isPending}>
                Add room
              </Button>
            </form>
            <ul className="flex flex-col divide-y divide-border text-sm">
              {selectedHostel.rooms.length === 0 ? (
                <li className="py-2 text-muted-foreground">No rooms yet</li>
              ) : (
                selectedHostel.rooms.map((room) => (
                  <li key={room.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      {room.name}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {room.occupied}/{room.capacity} beds
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete room ${room.name}`}
                      onClick={() => removeRoom.mutate(room.id)}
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
          <CardTitle>Bed allocations</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              allocate.mutate();
            }}
          >
            <select
              aria-label="Student for hostel"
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
              aria-label="Room for student"
              className="h-11 min-w-40 rounded-md border border-border bg-card px-3 text-sm"
              value={roomId}
              onChange={(event) => setRoomId(event.target.value)}
              required
            >
              <option value="">Room</option>
              {allRooms.map((room) => (
                <option key={room.id} value={room.id} disabled={room.occupied >= room.capacity}>
                  {room.hostelName} · {room.name} ({room.capacity - room.occupied} free)
                </option>
              ))}
            </select>
            <Input
              aria-label="Bed number"
              placeholder="Bed"
              className="w-24"
              value={bedNumber}
              onChange={(event) => setBedNumber(event.target.value)}
            />
            <Button type="submit" disabled={allocate.isPending}>
              Allocate
            </Button>
          </form>
          {allocate.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(allocate.error)}
            </p>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Hostel</TableHead>
                <TableHead>Room</TableHead>
                <TableHead>Bed</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(allocations.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No allocations yet
                  </TableCell>
                </TableRow>
              ) : (
                allocations.data?.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.studentName}</TableCell>
                    <TableCell>{row.hostelName}</TableCell>
                    <TableCell>{row.roomName}</TableCell>
                    <TableCell>{row.bedNumber ?? '-'}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove bed for ${row.studentName}`}
                        onClick={() => removeAllocation.mutate(row.id)}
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
