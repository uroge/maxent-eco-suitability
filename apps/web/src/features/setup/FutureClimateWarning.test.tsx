import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FutureClimateWarning } from './FutureClimateWarning';

describe('future climate warning', () => {
  afterEach(cleanup);

  it('names likely future-climate files and summarises long lists', () => {
    render(
      <FutureClimateWarning
        names={[
          'he85bi501.tif',
          'he85bi502.tif',
          'he85bi503.tif',
          'he85bi504.tif',
          'he85bi505.tif',
          'bio1.tif',
        ]}
      />
    );
    expect(
      screen.getByText(/^he85bi501.tif, he85bi502.tif, he85bi503.tif, 2 more look like/)
    ).toBeTruthy();
  });

  it('stays hidden for current-climate files', () => {
    const { container } = render(<FutureClimateWarning names={['bio1.tif', 'elevation.tif']} />);
    expect(container.textContent).toBe('');
  });
});
