import { useState, FormEvent, type CSSProperties } from "react";
import type { GetServerSideProps } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";
import Head from "next/head";

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email: email || null, password }),
      });
      if (res.ok) {
        window.location.href = "/dashboard";
      } else {
        const data = (await res.json()) as { error?: string };
        setError(data.error ?? "Registration failed");
      }
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Head>
        <title>Register — KeepClone</title>
      </Head>
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.logo}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="var(--accent, #8ab4f8)">
              <path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z" />
            </svg>
            <h1 style={styles.title}>KeepClone</h1>
          </div>
          <h2 style={styles.subtitle}>Create account</h2>
          <form onSubmit={(e) => void handleSubmit(e)} style={styles.form}>
            <input
              style={styles.input}
              type="text"
              placeholder="Username (min 3 chars)"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
            />
            <input
              style={styles.input}
              type="email"
              placeholder="Email (optional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              style={styles.input}
              type="password"
              placeholder="Password (min 8 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error && <p style={styles.error}>{error}</p>}
            <button style={styles.btn} type="submit" disabled={loading}>
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>
          <p style={styles.footer}>
            Already have an account?{" "}
            <a href="/auth/login" style={styles.link}>
              Sign in
            </a>
          </p>
        </div>
      </div>
    </>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  const session = await getIronSession<SessionData>(
    req as unknown as Request,
    res as unknown as Response,
    SESSION_OPTIONS,
  );
  if (session.user) {
    return { redirect: { destination: "/dashboard", permanent: false } };
  }
  return { props: {} };
};

const styles: Record<string, CSSProperties> = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#202124",
  },
  card: {
    background: "#2d2e30",
    borderRadius: "12px",
    padding: "2.5rem 2rem",
    width: "100%",
    maxWidth: "360px",
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
  },
  logo: {
    display: "flex",
    alignItems: "center",
    gap: "0.75rem",
    justifyContent: "center",
    marginBottom: "0.5rem",
  },
  title: {
    fontSize: "1.5rem",
    fontWeight: 700,
    color: "#e8eaed",
    margin: 0,
  },
  subtitle: {
    textAlign: "center",
    color: "#9aa0a6",
    fontSize: "1rem",
    margin: 0,
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "0.75rem",
  },
  input: {
    background: "#3c4043",
    border: "1px solid #5f6368",
    borderRadius: "6px",
    color: "#e8eaed",
    padding: "0.65rem 0.85rem",
    fontSize: "0.95rem",
    outline: "none",
  },
  error: {
    color: "#f28b82",
    fontSize: "0.85rem",
    margin: 0,
  },
  btn: {
    background: "#8ab4f8",
    color: "#202124",
    border: "none",
    borderRadius: "6px",
    padding: "0.7rem",
    fontWeight: 600,
    fontSize: "0.95rem",
    cursor: "pointer",
    marginTop: "0.25rem",
  },
  footer: {
    textAlign: "center",
    color: "#9aa0a6",
    fontSize: "0.85rem",
    margin: 0,
  },
  link: {
    color: "#8ab4f8",
    textDecoration: "none",
  },
};
