import type { GetServerSideProps } from "next";

export default function HomePage() {
  return null;
}

export const getServerSideProps: GetServerSideProps = async () => {
  return { redirect: { destination: "/auth/login", permanent: false } };
};
