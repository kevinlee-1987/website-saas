import * as React from "react";
import { cn } from "../lib/cn";
import { Input } from './Input';
import { Select } from './Select';
import { Textarea } from './Textarea';

export interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}

export function Field({ label, hint, error, htmlFor, className, children }: FieldProps) {
  const generated = React.useId();
  const single = React.isValidElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: React.AriaAttributes['aria-invalid'] }>(children)
    && ([Input, Select, Textarea, 'input', 'select', 'textarea'] as unknown[]).includes(children.type) ? children : null;
  const id = htmlFor ?? single?.props.id ?? generated;
  const description = [single?.props['aria-describedby'], hint ? `${generated}-hint` : '', error ? `${generated}-error` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
      </label>
      {single ? React.cloneElement(single, { id, 'aria-describedby': description, 'aria-invalid': error ? true : single.props['aria-invalid'] }) : children}
      {hint && <p id={`${generated}-hint`} className="text-xs leading-6 text-text-soft">{hint}</p>}
      {error && <p id={`${generated}-error`} data-ui="field-error" role="alert" className="text-sm leading-6">{error}</p>}
    </div>
  );
}
