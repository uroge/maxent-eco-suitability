'use client';

import { useRef, useState } from 'react';
import { Info } from 'lucide-react';
import type React from 'react';
import { IconButton } from './IconButton';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './Tooltip';

type InfoHelpProps = {
  label: string;
  children: string;
};

export const InfoHelp: React.FC<InfoHelpProps> = ({ label, children }) => {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  const dismiss = (): void => {
    setPinned(false);
    setOpen(false);
  };

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip open={open || pinned} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <IconButton
            className="-my-2 shrink-0 align-middle"
            label={`About ${label}`}
            ref={trigger}
            onBlur={dismiss}
            onClick={(event) => {
              event.preventDefault();
              setOpen(false);
              setPinned(!pinned);
            }}
          >
            <Info aria-hidden="true" size={16} />
          </IconButton>
        </TooltipTrigger>
        <TooltipContent
          className="pointer-events-auto z-[calc(var(--z-modal)+1)] w-max max-w-[min(18rem,calc(100vw-1.5rem))] whitespace-normal px-3 py-2 text-left text-sm font-normal normal-case leading-snug tracking-normal"
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            dismiss();
          }}
          onPointerDownOutside={(event) => {
            if (event.target instanceof Node && !trigger.current?.contains(event.target)) {
              dismiss();
            }
          }}
        >
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
