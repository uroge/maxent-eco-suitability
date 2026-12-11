import {
  defaultSuitabilityRamp,
  suitabilityRampSchema,
  type SuitabilityRamp,
} from '@ecosuitability/contracts';

const storageKey = 'ecosuitability:map-ramp';

/** The ramp chosen earlier in this browser session, if storage is available. */
export const readRampPreference = (): SuitabilityRamp => {
  try {
    const parsed = suitabilityRampSchema.safeParse(window.sessionStorage.getItem(storageKey));

    return parsed.success ? parsed.data : defaultSuitabilityRamp;
  } catch {
    return defaultSuitabilityRamp;
  }
};

export const writeRampPreference = (ramp: SuitabilityRamp): void => {
  try {
    window.sessionStorage.setItem(storageKey, ramp);
  } catch {
    // Storage can be blocked; the choice then lasts only while the page is open.
  }
};
