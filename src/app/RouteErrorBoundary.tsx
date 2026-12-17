import { Component, type ReactNode } from 'react'
import { Link } from 'react-router'
import { PageState } from '../components/ui'

type RouteBoundaryProps = { children: ReactNode; pathname: string }
type RouteBoundaryState = { failed: boolean; pathname: string }

export class RouteErrorBoundary extends Component<RouteBoundaryProps, RouteBoundaryState> {
  state = { failed: false, pathname: this.props.pathname }

  static getDerivedStateFromProps({ pathname }: RouteBoundaryProps, state: RouteBoundaryState) {
    return pathname === state.pathname ? null : { failed: false, pathname }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="container section-space" id="content" tabIndex={-1}>
        <PageState kind="error" title="Couldn’t open this page" action={<div className="account-actions">
          <button className="button button-primary" type="button" onClick={() => window.location.reload()}>Reload page</button>
          <Link className="button button-outline" to="/">Return home</Link>
        </div>} />
      </main>
    )
  }
}
