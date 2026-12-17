import { useState } from 'react';
import { cn } from '../../lib/cn';
import { HostelTab } from './hostel-tab';
import { InventoryTab } from './inventory-tab';
import { LibraryTab } from './library-tab';
import { TransportTab } from './transport-tab';

const TABS = ['Library', 'Transport', 'Hostel', 'Inventory'] as const;
type Tab = (typeof TABS)[number];

export function OperationsPage() {
  const [tab, setTab] = useState<Tab>('Library');

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Operations</h1>
        <p className="text-muted-foreground">Library, transport, hostel and inventory.</p>
      </div>

      <div
        role="tablist"
        aria-label="Operations sections"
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

      {tab === 'Library' ? <LibraryTab /> : null}
      {tab === 'Transport' ? <TransportTab /> : null}
      {tab === 'Hostel' ? <HostelTab /> : null}
      {tab === 'Inventory' ? <InventoryTab /> : null}
    </div>
  );
}
