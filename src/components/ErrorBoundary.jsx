import { Component } from "react";
import { AlertIcon } from "./ui/Icons";

/** fallback(error, retry): what to show instead of the plain error page. retry() shows the children again. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError && this.props.fallback) {
      return this.props.fallback(this.state.error, () => this.setState({ hasError: false, error: null }));
    }
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
          <div role="alert" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
              <AlertIcon className="h-6 w-6" />
            </span>
            <h1 className="mt-4 text-lg font-semibold text-navy-950">Something went wrong</h1>
            <p className="mt-1 text-sm text-slate-500">This page could not be shown. Reload it to try again.</p>
            {/* The technical reason helps a developer, never a customer */}
            {import.meta.env.DEV && this.state.error?.message && (
              <p className="mt-4 overflow-x-auto rounded-xl bg-slate-100 p-3 text-left font-mono text-xs text-slate-700">
                {this.state.error.message}
              </p>
            )}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.href = "/";
                }}
                className="h-11 cursor-pointer rounded-xl border border-slate-200 bg-white text-sm font-semibold text-navy-950 transition-colors hover:bg-slate-50"
              >
                Go to home
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="h-11 cursor-pointer rounded-xl bg-brand-600 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
