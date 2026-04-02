import type { GetServerSideProps } from "next";

// Callback page no longer used (Authentik removed). Redirect to dashboard.
export default function CallbackPage() {
  return null;
}

export const getServerSideProps: GetServerSideProps = async () => {
  return { redirect: { destination: "/dashboard", permanent: false } };
};
