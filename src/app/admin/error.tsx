"use client";
export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="cms-login">
      <h1>Administration unavailable</h1>
      <p>
        The requested record could not be loaded. Check the latest revision
        before retrying a change.
      </p>
      <button onClick={reset}>Reload</button>
    </main>
  );
}
