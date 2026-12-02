'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from './Button';

type ClipboardButtonProps = {
  label?: string;
  value: string;
};

export const ClipboardButton: React.FC<ClipboardButtonProps> = ({ label, value }) => {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      aria-label={label ? (copied ? `Copied: ${label}` : label) : undefined}
      variant="ghost"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? <Check size={15} /> : <Copy size={15} />}
      {copied ? 'Copied' : 'Copy'}
    </Button>
  );
};
