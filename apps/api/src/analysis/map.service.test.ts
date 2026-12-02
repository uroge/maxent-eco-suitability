import { afterEach, describe, expect, it, vi } from 'vitest';
import { analysisArtifactSpecifications } from '@ecosuitability/contracts';
import { MapService } from './map.service';

const analysisId = 'an_0123456789abcdef0123456789abcdef';
const principal = {
  userId: 'user_1',
  sessionId: 'session_1',
  role: 'user' as const,
};

const raster = {
  cog: true as const,
  overviewCount: 2,
  compression: 'DEFLATE',
  nodata: -9999,
  crs: 'EPSG:4326',
  bounds: [-10, -10, 10, 10] as [number, number, number, number],
  resolution: [1, 1] as [number, number],
  width: 20,
  height: 20,
  dataType: 'Float32',
  finiteValueCount: 400,
  minimum: 10,
  maximum: 20,
};

const analysis = {
  id: analysisId,
  status: 'succeeded',
  resultManifest: {
    resultExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    artifacts: analysisArtifactSpecifications.map((definition, index) => ({
      id: `ar_${String(index).padStart(32, '0')}`,
      ...definition,
      storageKey: `analyses/${analysisId}/results/${definition.filename}`,
    })),
  },
  mapAssets: [
    {
      id: `ml_${'1'.repeat(32)}`,
      datasetId: `ds_${'2'.repeat(32)}`,
      label: 'Elevation',
      storageKey: `analyses/${analysisId}/map-assets/elevation.tif`,
      terrainEligible: true,
      raster,
    },
  ],
  inputProfile: { rasters: [{ bounds: raster.bounds }] },
  executionSnapshot: { configuration: { visualization: { terrain: null } } },
};

const config = {
  getOrThrow: (key: string) =>
    ({
      TILE_SERVICE_URL: 'http://tiles:8081',
      TILE_INTERNAL_SHARED_SECRET: 'a'.repeat(32),
      TILE_REQUEST_TIMEOUT_MS: 5000,
      TILE_RESPONSE_MAX_BYTES: 1024,
    })[key],
  get: () => undefined,
};

describe('MapService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('authorizes a raw suitability window and supplies only the published raster key', async () => {
    const payload = Uint8Array.of(1, 2);
    const fetchWindow = vi.fn().mockResolvedValue(
      new Response(payload, {
        headers: { 'content-type': 'application/octet-stream' },
      }),
    );
    vi.stubGlobal('fetch', fetchWindow);
    const findOwned = vi.fn().mockResolvedValue(analysis);
    const service = new MapService(
      { findOwned } as never,
      {} as never,
      config as never,
    );
    await expect(
      service.suitabilityWindow(
        principal,
        analysisId,
        { z: 1, x: 0, y: 1 },
        'request-1',
      ),
    ).resolves.toEqual(payload);
    expect(findOwned).toHaveBeenCalledWith(analysisId, principal.userId);
    const [url, options] = fetchWindow.mock.calls[0]!;
    expect(url.pathname).toBe('/v1/suitability/tile');
    expect(url.searchParams.get('key')).toBe(
      `analyses/${analysisId}/results/suitability.tif`,
    );
    expect(options.headers).toMatchObject({
      'x-tile-secret': 'a'.repeat(32),
      'x-request-id': 'request-1',
    });
  });

  it('denies raw reads for unavailable and expired results', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const service = new MapService(
      {
        findOwned: vi
          .fn()
          .mockResolvedValueOnce(undefined)
          .mockResolvedValueOnce({
            ...analysis,
            resultManifest: {
              ...analysis.resultManifest,
              resultExpiresAt: '2020-01-01T00:00:00.000Z',
            },
          }),
      } as never,
      {} as never,
      config as never,
    );
    const bounds = { west: -1, south: -1, east: 1, north: 1 };
    for (let index = 0; index < 2; index += 1) {
      await expect(
        service.suitabilityWindow(principal, analysisId, bounds, undefined),
      ).rejects.toMatchObject({ statusCode: 404 });
    }
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects oversized raw windows from the private service', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array(2048), {
          headers: { 'content-type': 'application/octet-stream' },
        }),
      ),
    );
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
      {} as never,
      config as never,
    );
    await expect(
      service.suitabilityWindow(
        principal,
        analysisId,
        { z: 0, x: 0, y: 0 },
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 502 });
  });

  it('returns predictor legends from verified raster ranges', async () => {
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
      {} as never,
      config as never,
    );
    const result = await service.capabilities(principal, analysisId);
    expect(
      result.layers
        .find((layer) => layer.kind === 'predictor')
        ?.legend.map((item) => item.value),
    ).toEqual([10, 15, 20]);
  });

  it('describes suitability with the Terrain ramp used to render its tiles', async () => {
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
      {} as never,
      config as never,
    );
    const result = await service.capabilities(principal, analysisId);
    const suitability = result.layers.find(
      (layer) => layer.kind === 'suitability',
    );

    expect(suitability?.legend.map((item) => item.color)).toEqual([
      '#efe9d6',
      '#73a666',
      '#0f3d3b',
    ]);
  });

  it('samples outputs and predictors and calculates nearest occurrence distance', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ values: [0.75] })))
        .mockResolvedValueOnce(new Response(JSON.stringify({ values: [1] })))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ values: [123.5] })),
        ),
    );
    const storage = {
      getBytes: vi.fn().mockResolvedValue(
        new TextEncoder().encode(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [0.01, 0] },
              },
            ],
          }),
        ),
      ),
    };
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
      storage as never,
      config as never,
    );
    const result = await service.inspect(
      principal,
      analysisId,
      0,
      0,
      'request-1',
    );
    expect(result).toMatchObject({
      suitability: 0.75,
      thresholdClass: 1,
      predictors: { Elevation: 123.5 },
    });
    expect(result.nearestOccurrenceMetres).toBeGreaterThan(1000);
    expect(result.nearestOccurrenceMetres).toBeLessThan(1200);
  });

  it('rejects oversized and failed tile responses', async () => {
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
      {} as never,
      config as never,
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(new Uint8Array(2048), {
          headers: { 'content-length': '2048' },
        }),
      ),
    );
    await expect(
      service.tile(
        principal,
        analysisId,
        `ar_${'4'.padStart(32, '0')}`,
        0,
        0,
        0,
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 502 });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(new Uint8Array(2048))),
    );
    await expect(
      service.tile(
        principal,
        analysisId,
        `ar_${'4'.padStart(32, '0')}`,
        0,
        0,
        0,
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 502 });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
    await expect(
      service.terrain(principal, analysisId, 0, 0, 0, undefined),
    ).rejects.toMatchObject({ statusCode: 502 });
  });

  it('rejects invalid tile coordinates before contacting the private service', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
      {} as never,
      config as never,
    );
    await expect(
      service.tile(
        principal,
        analysisId,
        `ar_${'4'.padStart(32, '0')}`,
        1,
        2,
        0,
        undefined,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 'terrain'],
    ['viridis', 'viridis'],
  ] as const)(
    'asks the tile service for the %s suitability ramp',
    async (ramp, expected) => {
      const request = vi
        .fn()
        .mockResolvedValue(new Response(new Uint8Array([137, 80, 78, 71])));
      vi.stubGlobal('fetch', request);
      const service = new MapService(
        { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
        {} as never,
        config as never,
      );
      const suitability = analysis.resultManifest.artifacts.find(
        (artifact) => artifact.kind === 'suitability-raster',
      )!;

      await service.tile(
        principal,
        analysisId,
        suitability.id,
        0,
        0,
        0,
        undefined,
        ramp,
      );

      const url = new URL(String(request.mock.calls[0]![0]));
      expect(url.searchParams.get('ramp')).toBe(expected);
    },
  );

  it('returns a transparent tile outside the published raster bounds', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
      {} as never,
      config as never,
    );
    const result = await service.tile(
      principal,
      analysisId,
      `ar_${'4'.padStart(32, '0')}`,
      6,
      30,
      22,
      undefined,
    );
    expect(result.contentType).toBe('image/png');
    expect(Array.from(result.body.subarray(0, 8))).toEqual([
      137, 80, 78, 71, 13, 10, 26, 10,
    ]);
    expect(request).not.toHaveBeenCalled();
  });

  it('turns oversized vector reads into a bounded dependency response', async () => {
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(analysis) } as never,
      { getBytes: vi.fn().mockRejectedValue(new Error('too large')) } as never,
      config as never,
    );
    await expect(
      service.vector(principal, analysisId, `ar_${'6'.padStart(32, '0')}`),
    ).rejects.toMatchObject({ statusCode: 502 });
  });

  it('masks foreign ownership without calling the tile service', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const service = new MapService(
      { findOwned: vi.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      config as never,
    );
    await expect(
      service.capabilities(principal, analysisId),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(request).not.toHaveBeenCalled();
  });

  const withRasters = (
    rasters: Array<Record<string, unknown>>,
    profileBounds: number[],
  ) =>
    new MapService(
      {
        findOwned: vi.fn().mockResolvedValue({
          ...analysis,
          mapAssets: rasters.map((published, index) => ({
            ...analysis.mapAssets[0],
            id: `ml_${String(index).repeat(32)}`,
            raster: { ...raster, ...published },
          })),
          inputProfile: { rasters: [{ bounds: profileBounds }] },
        }),
      } as never,
      {} as never,
      config as never,
    );

  const suitabilityTile = (
    service: MapService,
    z: number,
    x: number,
    y: number,
  ) =>
    service.tile(
      principal,
      analysisId,
      `ar_${'4'.padStart(32, '0')}`,
      z,
      x,
      y,
      undefined,
    );

  it('uses the published geographic bounds when the inputs covered a larger area', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const service = withRasters(
      [{ geographicBounds: [5, 43, 16, 49] }],
      [-180, -60, 180, 90],
    );
    const { bounds } = await service.capabilities(principal, analysisId);
    expect(bounds).toEqual([5, 43, 16, 49]);
    await suitabilityTile(service, 6, 10, 22);
    expect(request).not.toHaveBeenCalled();
  });

  it('serves tiles for a projected result by its geographic bounds', async () => {
    const request = vi
      .fn()
      .mockImplementation(async () => new Response(Uint8Array.of(1)));
    vi.stubGlobal('fetch', request);
    const service = withRasters(
      [
        {
          crs: 'EPSG:3035',
          bounds: [4_000_000, 2_500_000, 4_500_000, 2_900_000],
          geographicBounds: [8, 45, 15, 49],
        },
      ],
      [4_000_000, 2_500_000, 4_500_000, 2_900_000],
    );
    const { bounds } = await service.capabilities(principal, analysisId);
    expect(bounds).toEqual([8, 45, 15, 49]);
    await suitabilityTile(service, 5, 16, 11);
    expect(request).toHaveBeenCalledOnce();
  });

  it('does not hide tiles of an older projected result without geographic bounds', async () => {
    const request = vi
      .fn()
      .mockImplementation(async () => new Response(Uint8Array.of(1)));
    vi.stubGlobal('fetch', request);
    const projected = [4_000_000, 2_500_000, 4_500_000, 2_900_000];
    const service = withRasters([{ bounds: projected }], projected);
    await suitabilityTile(service, 5, 16, 11);
    expect(request).toHaveBeenCalledOnce();
  });
});
