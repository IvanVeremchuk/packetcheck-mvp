"use client";

import { backend } from "@/lib/backend";

/**
 * Around the sign-in and sign-up forms: starts the backend when somebody uses the form, so it is ready by
 * the time they reach the app. Only opening the page does nothing, so bots do not wake it.
 */
export default function WakeBackend({ children }: { children: React.ReactNode }) {
  const wake = () => backend.wake();
  return <div onPointerDownCapture={wake} onKeyDownCapture={wake}>{children}</div>;
}
