import { connection } from "next/server";

export default async function CopyrightYear() {
  await connection();
  return <span>© {new Date().getFullYear()} HAIPAC Logistics</span>;
}
