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
import { apiFetch, errorMessage } from './shared';

type Item = {
  id: string;
  name: string;
  category: string | null;
  quantity: number;
  unit: string | null;
  reorderLevel: number;
};

type Movement = {
  id: string;
  itemName: string;
  type: string;
  quantity: number;
  reason: string | null;
  movedByName: string | null;
  createdAt: string;
};

export function InventoryTab() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [unit, setUnit] = useState('');
  const [reorderLevel, setReorderLevel] = useState('0');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [moveType, setMoveType] = useState<'in' | 'out' | 'adjust'>('in');
  const [moveQuantity, setMoveQuantity] = useState('');
  const [reason, setReason] = useState('');

  const items = useQuery({
    queryKey: ['inventory-items'],
    queryFn: () => apiFetch<Item[]>('/api/operations/inventory/items'),
  });
  const movements = useQuery({
    queryKey: ['inventory-movements', selectedItemId],
    queryFn: () =>
      apiFetch<Movement[]>(
        `/api/operations/inventory/movements${selectedItemId ? `?itemId=${selectedItemId}` : ''}`,
      ),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['inventory-items'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
  };

  const addItem = useMutation({
    mutationFn: () =>
      apiFetch('/api/operations/inventory/items', {
        method: 'POST',
        body: JSON.stringify({
          name,
          ...(category ? { category } : {}),
          quantity: Number(quantity) || 0,
          ...(unit ? { unit } : {}),
          reorderLevel: Number(reorderLevel) || 0,
        }),
      }),
    onSuccess: () => {
      setName('');
      setCategory('');
      setQuantity('0');
      setUnit('');
      setReorderLevel('0');
      refresh();
    },
  });

  const removeItem = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/operations/inventory/items/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  const move = useMutation({
    mutationFn: () =>
      apiFetch(`/api/operations/inventory/items/${selectedItemId}/movements`, {
        method: 'POST',
        body: JSON.stringify({
          type: moveType,
          quantity: Number(moveQuantity),
          ...(reason ? { reason } : {}),
        }),
      }),
    onSuccess: () => {
      setMoveQuantity('');
      setReason('');
      refresh();
    },
  });

  const selectedItem = (items.data ?? []).find((item) => item.id === selectedItemId);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Inventory</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              addItem.mutate();
            }}
          >
            <Input
              aria-label="Item name"
              placeholder="Item name"
              className="min-w-40 flex-1"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <Input
              aria-label="Item category"
              placeholder="Category"
              className="w-36"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            />
            <Input
              aria-label="Item quantity"
              type="number"
              min={0}
              className="w-24"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
            <Input
              aria-label="Item unit"
              placeholder="Unit"
              className="w-24"
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
            />
            <Input
              aria-label="Reorder level"
              type="number"
              min={0}
              className="w-28"
              value={reorderLevel}
              onChange={(event) => setReorderLevel(event.target.value)}
            />
            <Button type="submit" loading={addItem.isPending}>
              <Plus className="size-4" aria-hidden="true" />
              Add item
            </Button>
          </form>
          {addItem.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(addItem.error)}
            </p>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Reorder at</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(items.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No items yet
                  </TableCell>
                </TableRow>
              ) : (
                items.data?.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell>{item.category ?? '-'}</TableCell>
                    <TableCell
                      className={item.quantity <= item.reorderLevel ? 'text-destructive' : undefined}
                    >
                      {item.quantity} {item.unit ?? ''}
                    </TableCell>
                    <TableCell>{item.reorderLevel}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setSelectedItemId(selectedItemId === item.id ? '' : item.id)
                        }
                      >
                        Adjust
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${item.name}`}
                        onClick={() => removeItem.mutate(item.id)}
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

      {selectedItem ? (
        <Card>
          <CardHeader>
            <CardTitle>Movements for {selectedItem.name}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                move.mutate();
              }}
            >
              <select
                aria-label="Movement type"
                className="h-11 rounded-md border border-border bg-card px-3 text-sm"
                value={moveType}
                onChange={(event) => setMoveType(event.target.value as 'in' | 'out' | 'adjust')}
              >
                <option value="in">Stock in</option>
                <option value="out">Stock out</option>
                <option value="adjust">Set to</option>
              </select>
              <Input
                aria-label="Movement quantity"
                type="number"
                min={1}
                className="w-28"
                value={moveQuantity}
                onChange={(event) => setMoveQuantity(event.target.value)}
                required
              />
              <Input
                aria-label="Movement reason"
                placeholder="Reason"
                className="min-w-40 flex-1"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <Button type="submit" variant="secondary" disabled={!moveQuantity} loading={move.isPending}>
                Save movement
              </Button>
            </form>
            {move.error ? (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage(move.error)}
              </p>
            ) : null}

            <ul className="flex flex-col divide-y divide-border text-sm">
              {(movements.data ?? []).length === 0 ? (
                <li className="py-2 text-muted-foreground">No movements yet</li>
              ) : (
                movements.data?.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium capitalize">{row.type}</span> {row.quantity}
                      {row.reason ? ` · ${row.reason}` : ''}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(row.createdAt).toLocaleString()} · {row.movedByName ?? '-'}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
