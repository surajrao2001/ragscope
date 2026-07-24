import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { LoginForm } from "./LoginForm";

function LoginFormFallback() {
  return (
    <Panel className="w-full max-w-sm" bodyClassName="p-6">
      <div className="h-64 animate-pulse rounded-md bg-bg-inset" />
    </Panel>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFormFallback />}>
      <LoginForm />
    </Suspense>
  );
}
