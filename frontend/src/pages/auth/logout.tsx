import type { GetServerSideProps } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS, AUTHENTIK_ISSUER_URL } from "@/lib/auth";
import type { SessionData } from "@/lib/auth";

export default function LogoutPage() {
  return null;
}

export const getServerSideProps: GetServerSideProps = async ({ req, res }) => {
  const session = await getIronSession<SessionData>(
    req as unknown as Request,
    res as unknown as Response,
    SESSION_OPTIONS,
  );

  const idToken = session.user?.idToken ?? "";

  // Destroy local session first
  session.destroy();

  const appUrl = `https://${process.env.NEXT_PUBLIC_APP_DOMAIN}`;

  if (idToken) {
    const params = new URLSearchParams({
      id_token_hint: idToken,
      post_logout_redirect_uri: appUrl,
    });
    return {
      redirect: {
        destination: `${AUTHENTIK_ISSUER_URL}/end-session/?${params.toString()}`,
        permanent: false,
      },
    };
  }

  return { redirect: { destination: "/", permanent: false } };
};
