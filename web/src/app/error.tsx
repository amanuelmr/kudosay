'use client';

// Next requires an error boundary to be a client component. Like the Go
// pages, it says no more than that something failed on our side.
export default function ErrorPage() {
  return (
    <main className="wrap rhero nf">
      <title>Internal Server Error · Kudosay</title>
      <h1 className="ph1">Internal Server Error</h1>
    </main>
  );
}
