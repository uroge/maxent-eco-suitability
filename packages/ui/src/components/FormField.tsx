import type React from 'react';
import { cn } from '../lib/cn';
import { InfoHelp } from './InfoHelp';

type FormFieldProps = React.ComponentProps<'div'> & {
  label: string;
  htmlFor: string;
  description?: string;
  help?: string;
  error?: string;
};

export const FormField: React.FC<FormFieldProps> = ({
  children,
  className,
  description,
  error,
  help,
  htmlFor,
  label,
  ...props
}) => (
  <div className={cn('space-y-2', className)} {...props}>
    <div className="flex items-center text-sm font-medium text-foreground">
      <label htmlFor={htmlFor} id={`${htmlFor}-label`}>
        {label}
      </label>
      {help ? <InfoHelp label={label}>{help}</InfoHelp> : null}
    </div>
    {children}
    {error ? <p className="text-sm text-destructive">{error}</p> : null}
    {!error && description ? (
      <p className="text-xs text-muted-foreground" id={`${htmlFor}-description`}>
        {description}
      </p>
    ) : null}
  </div>
);
