type ContourProgressProps = {
  label: string;
  value: number;
};

const wave = 'M2 6C30 2 50 10 80 6S130 2 160 6S210 10 238 6';

export const ContourProgress: React.FC<ContourProgressProps> = ({ label, value }) => {
  const bounded = Math.min(100, Math.max(0, value));

  return (
    <div
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={bounded}
      className="w-full max-w-xs"
      role="progressbar"
    >
      <svg aria-hidden="true" className="h-3 w-full" fill="none" viewBox="0 0 240 12">
        <path
          d={wave}
          stroke="currentColor"
          strokeLinecap="round"
          strokeOpacity={0.16}
          strokeWidth={1.5}
        />
        <path
          className="text-lichen transition-[stroke-dashoffset] duration-700 ease-out"
          d={wave}
          pathLength={1}
          stroke="currentColor"
          strokeDasharray={1}
          strokeDashoffset={1 - bounded / 100}
          strokeLinecap="round"
          strokeWidth={1.5}
        />
      </svg>
    </div>
  );
};
