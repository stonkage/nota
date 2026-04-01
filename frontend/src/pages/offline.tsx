import Head from "next/head";
import Link from "next/link";

export default function OfflinePage() {
  return (
    <>
      <Head>
        <title>Offline — KeepClone</title>
      </Head>
      <main
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          gap: "1.5rem",
          padding: "2rem",
          textAlign: "center",
        }}
      >
        <svg
          width="64"
          height="64"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="1" y1="1" x2="23" y2="23" />
          <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" />
          <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39" />
          <path d="M10.71 5.05A16 16 0 0 1 22.56 9" />
          <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
          <line x1="12" y1="20" x2="12.01" y2="20" />
        </svg>

        <h1 style={{ fontSize: "1.75rem", fontWeight: 600 }}>You&apos;re offline</h1>
        <p style={{ color: "var(--text-secondary)", maxWidth: "360px" }}>
          No internet connection detected. Any changes you make will sync
          automatically once you&apos;re back online.
        </p>

        <button
          onClick={() => window.location.reload()}
          style={{
            padding: "0.625rem 1.5rem",
            background: "var(--accent)",
            color: "#202124",
            border: "none",
            borderRadius: "var(--radius)",
            fontWeight: 600,
            fontSize: "0.9rem",
          }}
        >
          Try again
        </button>

        <Link href="/dashboard" style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
          Go to dashboard (cached)
        </Link>
      </main>
    </>
  );
}
