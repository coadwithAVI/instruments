import { Component, type ReactNode } from 'react';

export default class AppErrorBoundary extends Component<{children: ReactNode}, {error: string | null}> {
  state: {error: string | null} = {error: null};
  static getDerivedStateFromError(error: unknown) {
    return {error: error instanceof Error ? error.message : String(error)};
  }
  render() {
    if (this.state.error) return <main className="wrap"><section className="card" role="alert">
      <h1>The instrument studio could not start</h1>
      <p>Please download the latest HTML from GitHub and open that copy in a current Chrome or Edge browser.</p>
      <pre style={{whiteSpace: 'pre-wrap'}}>{this.state.error}</pre>
      <button className="btn" onClick={() => window.location.reload()}>Reload</button>
    </section></main>;
    return this.props.children;
  }
}
