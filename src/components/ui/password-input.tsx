import { Lightbulb, LightbulbOff } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../lib/cn';
import { Input, type InputProps } from './input';

/**
 * Password field with a reveal toggle. The lightbulb metaphor: off while the
 * password is hidden, lit (amber glow) while it is visible.
 */
export function PasswordInput({ className, ...props }: Omit<InputProps, 'type'>) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? 'text' : 'password'}
        className={cn('pr-12', className)}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
        className={cn(
          'absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          visible && 'text-accent hover:text-accent',
        )}
      >
        <span key={visible ? 'on' : 'off'} className="animate-pop">
          {visible ? (
            <Lightbulb
              className="size-4 drop-shadow-[0_0_6px_rgba(217,119,6,0.6)]"
              aria-hidden="true"
            />
          ) : (
            <LightbulbOff className="size-4" aria-hidden="true" />
          )}
        </span>
      </button>
    </div>
  );
}
