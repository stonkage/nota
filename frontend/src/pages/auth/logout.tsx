import type { GetServerSideProps } from "next";
import { getIronSession } from "iron-session";
import { SESSION_OPTIONS } from "@/lib/auth";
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

  session.destroy();

  return { redirect: { destination: "/", permanent: false } };
};
