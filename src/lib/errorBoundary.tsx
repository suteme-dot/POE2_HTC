import React from 'react';

/**
 * The app's top-level error boundary: a render that throws shows the fallback instead of a blank page.
 *
 * This fork reports errors to nobody. The original app sent them to its author's Sentry project; a
 * Japanese copy has no business doing that, so the reporting is removed, not switched off. React
 * itself still logs the error to the browser console, which is where a player's "問題を報告" report
 * picks up from.
 */
export class ErrorBoundary extends React.Component<
  { readonly fallback: React.ReactNode; readonly children: React.ReactNode },
  { readonly failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
