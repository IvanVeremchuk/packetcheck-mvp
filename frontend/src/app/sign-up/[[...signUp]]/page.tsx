import { SignUp } from "@clerk/nextjs";
import "../../landing.css";
import WakeBackend from "@/components/WakeBackend";
import { Footer, SiteHeader } from "@/components/landing/Chrome";

// The form itself is Clerk's. Its colours and corners are set here to match the rest of the site.
const look = {
  variables: { colorPrimary: "#0f6b46", colorText: "#15181b", colorBackground: "#ffffff", borderRadius: "12px", fontFamily: "inherit", fontSize: "1rem" },
};

export default function SignUpPage() {
  return (
    <div className="pc">
      <SiteHeader account={false} />
      <main id="main" className="pc-wrap pc-sign">
        <WakeBackend>
          <SignUp routing="path" path="/sign-up" appearance={look} />
        </WakeBackend>
        <p className="pc-sign__help">
          Need help?{" "}
          <a href="mailto:hello@packetcheck.net">hello@packetcheck.net</a>
        </p>
      </main>
      <Footer />
    </div>
  );
}
