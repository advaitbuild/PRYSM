"use client";

import { Component, type ReactNode } from "react";
import { MessageCircle } from "lucide-react";

/* A crash inside Chat must never take the whole app down with it.
   The boundary shows a calm recovery card; "Try again" remounts Chat
   fresh, and the rest of PRYSM keeps working either way. */
export class ChatErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean; attempt: number }
> {
  state = { failed: false, attempt: 0 };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error("Chat crashed and was contained:", error);
  }

  render() {
    if (this.state.failed) {
      return (
        <section className="surface chat-setup" role="alert">
          <MessageCircle size={28} />
          <h3>Chat hit a snag</h3>
          <p>Your conversations are safe. Try again, and if it keeps happening, reload the page.</p>
          <span style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <button
              type="button"
              className="primary-button"
              onClick={() => this.setState(s => ({ failed: false, attempt: s.attempt + 1 }))}
            >
              Try again
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => window.location.reload()}
            >
              Reload page
            </button>
          </span>
        </section>
      );
    }
    return <div key={this.state.attempt} style={{ display: "contents" }}>{this.props.children}</div>;
  }
}
