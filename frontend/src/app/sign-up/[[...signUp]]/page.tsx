import { SignUp } from "@clerk/nextjs";
import WakeBackend from "@/components/WakeBackend";

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-white">
      <WakeBackend>
        <SignUp routing="path" path="/sign-up" />
      </WakeBackend>
      <p className="mt-4 text-sm">
        Need help?{" "}
        <a className="inline-flex min-h-11 items-center underline" href="mailto:hello@packetcheck.net">hello@packetcheck.net</a>
      </p>
    </div>
  );
}
