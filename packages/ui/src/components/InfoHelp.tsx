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
  const openBeforePress = useRef<boolean | null>(null);

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <IconButton
            className="relative size-5 shrink-0 align-middle after:absolute after:-inset-2.5 after:content-['']"
            label={`About ${label}`}
            onPointerDown={() => {
              // Radix closes the tooltip on pointer down, before the click fires.
              openBeforePress.current = open;
            }}
            onPointerCancel={() => {
              openBeforePress.current = null;
            }}
            onClick={(event) => {
              event.preventDefault();
              const wasOpen = event.detail === 0 ? open : (openBeforePress.current ?? open);
              openBeforePress.current = null;
              setOpen(!wasOpen);
            }}
          >
            <Info aria-hidden="true" size={16} />
          </IconButton>
        </TooltipTrigger>
        <TooltipContent
          className="pointer-events-auto z-[calc(var(--z-modal)+1)] w-max max-w-[min(18rem,calc(100vw-1.5rem))] whitespace-normal px-3 py-2 text-left text-sm font-normal normal-case leading-snug tracking-normal"
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            setOpen(false);
          }}
        >
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
