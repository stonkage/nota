import Head from "next/head";
import Link from "next/link";

export default function HomePage() {
  return (
    <>
      <Head>
        <title>KeepClone — Notes &amp; Lists</title>
        <meta name="description" content="A Google Keep-style note-taking and list app" />
      </Head>
      <main
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          gap: "2rem",
          padding: "2rem",
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="var(--accent)">
            <path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z" />
          </svg>
          <h1 style={{ fontSize: "2rem", fontWeight: 700 }}>KeepClone</h1>
        </div>

        <p style={{ color: "var(--text-secondary)", maxWidth: "400px", fontSize: "1.05rem" }}>
          Capture ideas, make lists, and stay organised — right from your browser.
        </p>

        <Link
          href="/auth/login"
          style={{
            padding: "0.75rem 2rem",
            background: "var(--accent)",
            color: "#202124",
            borderRadius: "var(--radius)",
            fontWeight: 600,
            fontSize: "1rem",
          }}
        >
          Sign in with Authentik
        </Link>
      </main>
    </>
  );
}
