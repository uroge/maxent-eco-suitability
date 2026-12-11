import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContentPage } from './ContentPage';

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  UserButton: () => null,
}));

const section = (id: string) => ({ id, title: `Section ${id}`, content: <p>Body {id}</p> });

describe('ContentPage', () => {
  afterEach(cleanup);

  it('sets the eyebrow, title, intro and one heading per section', () => {
    render(
      <ContentPage
        eyebrow="Support"
        intro="Introduction"
        sections={[section('a'), section('b')]}
        title="Field guide"
      />
    );

    expect(screen.getByText('Support')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Field guide' })).toBeDefined();
    expect(screen.getByText('Introduction')).toBeDefined();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    ).toEqual(['Section a', 'Section b']);
    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull();
  });

  it('adds a contents list linking to each section on long pages', () => {
    render(
      <ContentPage
        eyebrow="Methodology"
        intro="Introduction"
        sections={['a', 'b', 'c', 'd'].map(section)}
        title="Field guide"
      />
    );

    const contents = screen.getByRole('navigation', { name: 'On this page' });
    expect(
      within(contents)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(['#a', '#b', '#c', '#d']);
    expect(document.getElementById('c')?.textContent).toContain('Section c');
  });
});
