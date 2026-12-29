import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CatalogImage from './CatalogImage';
import CatalogNotice from './CatalogNotice';
import { SkeletonCards } from './CatalogSkeleton';

afterEach(cleanup);

it('reserves the poster slot only while hiding decorative placeholders from assistive technology', () => {
  const { container } = render(<div aria-busy="true"><SkeletonCards count={3}/></div>);
  expect(container.querySelectorAll('.poster-skeleton[aria-hidden="true"]')).toHaveLength(3);
  expect(container.querySelectorAll('.skeleton-poster-art')).toHaveLength(3);
  expect(container.querySelectorAll('.skeleton-card-title')).toHaveLength(0);
  expect(container.querySelectorAll('.skeleton-card-meta')).toHaveLength(0);
});

it('keeps image dimensions and lazy loading on failure, and loads a new source when changed', async () => {
  const { rerender } = render(<CatalogImage src="/poster.jpg" alt="Título" width={500} height={750}/>);
  const image = screen.getByRole('img', { name: 'Título' });
  expect(image).toHaveAttribute('loading', 'lazy');
  expect(image).toHaveAttribute('decoding', 'async');
  await waitFor(() => expect(image).toHaveAttribute('src', '/poster.jpg'));
  expect(image).toHaveAttribute('loading', 'eager');
  fireEvent.error(image);
  expect(image).toHaveAttribute('src', '/placeholder.svg');
  expect(image).toHaveAttribute('width', '500');
  expect(image).toHaveAttribute('height', '750');
  rerender(<CatalogImage src="/another.jpg" alt="Título" width={500} height={750}/>);
  expect(image).toHaveAttribute('src', '/another.jpg');
});

it('announces loading errors and offers a retry action', () => {
  const retry = vi.fn();
  render(<CatalogNotice onRetry={retry}>Não foi possível carregar.</CatalogNotice>);
  expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar.');
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
  expect(retry).toHaveBeenCalledOnce();
});
