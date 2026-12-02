import type React from 'react';
import { cn } from '../lib/cn';
import { InfoHelp } from './InfoHelp';

type FieldAccessibility = {
  labelId: string;
  describedBy: string | undefined;
};

type FormFieldProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  children?: React.ReactNode | ((accessibility: FieldAccessibility) => React.ReactNode);
  label: string;
  htmlFor: string;
  description?: string;
  help?: string;
  error?: string;
  group?: boolean;
};

export const FormField: React.FC<FormFieldProps> = ({
  children,
  className,
  description,
  error,
  group,
  help,
  htmlFor,
  label,
  ...props
}) => {
  const labelId = `${htmlFor}-label`;
  const descriptionId = description ? `${htmlFor}-description` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-2', className)} {...props}>
      <div className="flex items-center text-sm font-semibold text-foreground">
        {group ? (
          <span id={labelId}>{label}</span>
        ) : (
          <label htmlFor={htmlFor} id={labelId}>
            {label}
          </label>
        )}
        {help ? <InfoHelp label={label}>{help}</InfoHelp> : null}
      </div>
      {typeof children === 'function' ? children({ labelId, describedBy }) : children}
      {error ? (
        <p className="text-sm font-medium text-destructive" id={errorId}>
          {error}
        </p>
      ) : null}
      {description ? (
        <p className="text-xs text-muted-foreground" id={descriptionId}>
          {description}
        </p>
      ) : null}
    </div>
  );
};
