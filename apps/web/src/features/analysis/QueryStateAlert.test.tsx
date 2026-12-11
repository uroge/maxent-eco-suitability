import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryStateAlert } from './QueryStateAlert';

describe('QueryStateAlert', () => {
  afterEach(cleanup);

  it('shows the title and message in an alert with a retry action', () => {
    const onRetry = vi.fn();
    render(
      <QueryStateAlert message="Try again shortly." title="Results unavailable" onRetry={onRetry} />
    );

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Results unavailable');
    expect(alert.textContent).toContain('Try again shortly.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
