import Link from "next/link";
export function AppShell({ children }: { children: React.ReactNode }) {
 return <div className="min-h-screen"><header className="border-b bg-white" style={{borderColor:"var(--border)"}}><div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4"><Link href="/" className="text-lg font-semibold">DossierHub</Link><span className="text-xs" style={{color:"var(--muted)"}}>Foundation preview</span></div></header><main className="mx-auto max-w-6xl px-6 py-10">{children}</main></div>;
}
