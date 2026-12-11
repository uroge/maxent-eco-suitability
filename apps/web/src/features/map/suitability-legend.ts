import {
  suitabilityRamps,
  type MapCapabilities,
  type SuitabilityRamp,
} from '@ecosuitability/contracts';

type LegendEntry = MapCapabilities['layers'][number]['legend'][number];

/** Every stop of a suitability ramp, positioned on the 0–1 scale. */
export const suitabilityLegendEntries = (ramp: SuitabilityRamp): LegendEntry[] => {
  const stops = suitabilityRamps[ramp];

  return stops.map((color, index) => {
    const value = index / (stops.length - 1);

    return {
      color,
      label: index === 0 ? 'Low' : index === stops.length - 1 ? 'High' : value.toFixed(1),
      value,
    };
  });
};
