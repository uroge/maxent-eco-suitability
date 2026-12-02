import { describe, expect, it } from 'vitest';
import { fewLocationsWarning, looksLikeFutureClimate } from './data-warnings';

describe('data warnings', () => {
  it.each([
    'he85bi501.tif',
    'he85bi5019.tif',
    'mi45pr7012.tif',
    'wc2.1_2.5m_bioc_ACCESS-CM2_ssp585_2041-2060.tif',
    'bio1_ssp2-4.5.tif',
    'tmean_rcp85.tif',
    'CMIP6_bio12.tif',
    'future_rainfall.tif',
    'precipitation_2070.tif',
    'temperature_2050s.tif',
  ])('recognises the future-climate name %s', (name) => {
    expect(looksLikeFutureClimate(name)).toBe(true);
  });

  it.each([
    'wc2.1_2.5m_bio_1.tif',
    'bio12.tif',
    'elevation_2050m.tif',
    'landcover_2020.tif',
    'chelsa_bio10_1981-2010.tif',
    'he_bio_01.tif',
    'dem2050.tif',
    'ndvi_20240101.tif',
  ])('does not flag %s', (name) => {
    expect(looksLikeFutureClimate(name)).toBe(false);
  });

  it('warns about few locations per predictor', () => {
    expect(fewLocationsWarning(39, 19)).toBe(
      '39 usable locations for 19 predictors is fewer than 10 per predictor, so the model may overfit. Consider fewer predictors.'
    );
    expect(fewLocationsWarning(40, 4)).toBeNull();
  });
});
