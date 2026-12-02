import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalOccurrencePreview, summarizePoints } from './LocalOccurrencePreview';

describe('summarizePoints', () => {
  it('counts points and measures their extent', () => {
    expect(
      summarizePoints([
        [18, 45],
        [26.5, 47.25],
        [20, 44],
      ])
    ).toEqual({ count: 3, extent: [18, 44, 26.5, 47.25] });
  });
});

describe('LocalOccurrencePreview', () => {
  afterEach(cleanup);

  it('plots the selected points with their count and extent', () => {
    const { container } = render(
      <LocalOccurrencePreview
        points={[
          [18, 45],
          [26.5, 47.25],
        ]}
      />
    );

    expect(screen.getByText('2')).toBeDefined();
    expect(screen.getByText('18.00–26.50° E')).toBeDefined();
    expect(container.querySelectorAll('circle')).toHaveLength(2);
    expect(screen.getByRole('img', { name: /2 occurrence points/ })).toBeDefined();
  });
});
