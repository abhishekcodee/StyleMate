import type { Metadata } from "next";
import { Legal } from "@/components/legal";

export const metadata: Metadata = { title: "Terms" };

export default function Page() {
  return <Legal title="Terms" sections={[
    ["The service", ["STYLEMATE AI gives fashion suggestions. They are opinions, produced partly by AI, and can be wrong. Undertone and color results depend on light and camera. Try-on pictures are generated previews and don't show fit or size."]],
    ["Your account", ["Give a working email and keep your password to yourself. If you are under 18, use STYLEMATE only with a parent or guardian's permission."]],
    ["Your photos", ["Upload only photos of yourself, or of someone who has agreed. Don't upload nudity, or anything illegal. Your photos stay yours. You let us process them only to provide the features you use."]],
    ["Paid plans", ["Each payment covers 30 days and doesn't renew by itself. A plan starts once our payment provider confirms the payment. Unused monthly limits don't carry over. Ending a plan early moves you to Free at once. Your legal refund rights are not affected."]],
    ["Shopping", ["Products are sold by other shops. Prices and stock change, so check them there before you buy. Links may earn us a commission."]],
    ["Fair use", ["Don't attack the service, get around its limits, or use it to make misleading pictures of other people. We may suspend accounts that do."]],
  ]} />;
}
