import { useState, useEffect, FormEvent, useMemo, type CSSProperties } from "react";
import type { GetServerSideProps } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";
import Head from "next/head";

interface OidcConfig {
  enabled: boolean;
  display_name: string;
}

const ACCENTS = ["#fbbc04","#8ab4f8","#81c995","#f28b82","#d7aefb","#a8f0e6","#fdcfe8","#fc9c4a"];
const LOGO_TEXT_DARK = "#202124";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [oidcLoading, setOidcLoading] = useState(false);
  const [oidc, setOidc] = useState<OidcConfig | null>(null);
  const accent = useMemo(() => ACCENTS[Math.floor(Math.random() * ACCENTS.length)]!, []);

  useEffect(() => {
    // Client-side session check
    fetch("/api/auth/session")
      .then((r) => { if (r.ok) window.location.replace("/dashboard"); })
      .catch(() => { /* not authenticated, stay on login */ });
    // Fetch OIDC config
    fetch("/api/auth/oidc-config")
      .then((r) => r.ok ? r.json() as Promise<OidcConfig> : Promise.reject())
      .then((cfg) => { if (cfg.enabled) setOidc(cfg); })
      .catch(() => { /* OIDC not available */ });
  }, []);

  function onFocus(e: React.FocusEvent<HTMLInputElement>) {
    setTimeout(() => e.target.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
  }

  async function handleSso() {
    setError(null);
    setOidcLoading(true);
    try {
      const res = await fetch("/api/auth/oidc-redirect");
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setError(d.error ?? "SSO unavailable");
        return;
      }
      const { url } = (await res.json()) as { url: string };
      window.location.href = url;
    } catch {
      setError("Network error");
    } finally {
      setOidcLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        window.location.href = "/dashboard";
      } else {
        const data = (await res.json()) as { error?: string };
        setError(data.error ?? "Login failed");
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
        <title>Sign in — Nota</title>
      </Head>
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.logo}>
            <svg width="36" height="36" viewBox="0 0 100 100">
              <rect width="100" height="100" rx="22" fill={accent}/>
              <g transform="translate(50,50) scale(3.0) translate(-12,-12)">
                <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" fill={LOGO_TEXT_DARK}/>
              </g>
            </svg>
            <h1 style={{ ...styles.title, color: accent }}>Nota</h1>
          </div>
          <h2 style={styles.subtitle}>Sign in</h2>
          <form onSubmit={(e) => void handleSubmit(e)} style={styles.form}>
            <input
              style={styles.input}
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onFocus={onFocus}
              required
              autoFocus
            />
            <input
              style={styles.input}
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onFocus={onFocus}
              required
            />
            {error && <p style={styles.error}>{error}</p>}
            <button style={{ ...styles.btn, background: accent, color: LOGO_TEXT_DARK }} type="submit" disabled={loading}>
              {loading ? "Signing In…" : "Sign In"}
            </button>
          </form>
          {oidc && (
            <>
              <div style={styles.divider}>
                <span style={styles.dividerText}>or</span>
              </div>
              <button
                style={{ ...styles.btn, background: "#3c4043", color: "#e8eaed", border: "1px solid #5f6368" }}
                type="button"
                onClick={() => void handleSso()}
                disabled={oidcLoading}
              >
                {oidcLoading ? "Redirecting…" : `Sign in with ${oidc.display_name}`}
              </button>
            </>
          )}
          <p style={styles.footer}>
            No account?{" "}
            <a href="/auth/register" style={{ ...styles.link, color: accent }}>
              Register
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
    minHeight: "100dvh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#202124",
    padding: "1rem",
    overflowY: "auto",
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
    fontFamily: "'Pacifico', cursive",
    fontSize: "1.8rem",
    fontWeight: 400,
    color: "#fbbc04",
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
  divider: {
    display: "flex",
    alignItems: "center",
    gap: "0.75rem",
  },
  dividerText: {
    color: "#5f6368",
    fontSize: "0.8rem",
    flexShrink: 0,
    margin: "0 auto",
  },
};
