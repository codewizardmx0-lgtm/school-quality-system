import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../contexts/ThemeContext';
import { ColorModeToggle } from '../components/ui/ColorModeToggle';

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
  }),
}));

describe('Color Mode (Light / Dark) Persistence & Toggling', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';
  });

  const renderToggle = () => {
    const qc = new QueryClient();
    return render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <ColorModeToggle />
        </ThemeProvider>
      </QueryClientProvider>
    );
  };

  it('restores saved dark mode from localStorage on mount and toggles cleanly back to light mode', () => {
    localStorage.setItem('app_theme', 'dark');
    renderToggle();

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    const btn = screen.getByRole('button', { name: 'التبديل إلى الوضع الفاتح' });
    fireEvent.click(btn);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(localStorage.getItem('app_theme')).toBe('light');
  });

  it('defaults to light mode and switches to dark mode on click', () => {
    renderToggle();

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    const btn = screen.getByRole('button', { name: 'التبديل إلى الوضع الداكن' });
    fireEvent.click(btn);

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(localStorage.getItem('app_theme')).toBe('dark');
  });
});
