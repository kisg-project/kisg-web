import { AuthScene } from "@/components/shared/auth-scene";

export default function AgentAuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthScene label="Portal agen">{children}</AuthScene>;
}
