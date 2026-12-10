import type { Metadata } from "next";
import { Legal } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy" };

export default function Page() {
  return <Legal title="Privacy" sections={[
    ["What we keep", ["Your name, email and a one-way hash of your password. The style profile you choose to fill in. Your photos, wardrobe, looks, palettes, reports and conversations. Records of payments, but never card details, which go straight to Razorpay. Counts of how you use AI features, so plan limits work."]],
    ["Your photographs", ["They are private to your account. There are no public links, and administrators can't open them from the admin panel. Location and camera details are stripped when you upload.", "We delete photos after 90 days unless you choose another period in Settings. You can delete any photo at once. Try-ons made from a photo are deleted with it."]],
    ["When a photo leaves our servers", ["Only when you agree on the page, each time. Color analysis sends that photo to Anthropic. Virtual try-on sends your photo and the garment to fal.ai. Photos of clothes go to Anthropic when you ask us to identify them.", "Outfit, assistant and report requests send the relevant parts of your profile, color results and wardrobe list to Anthropic. Outfit pictures send a description to fal.ai. These companies may keep request data for a limited time under their own terms."]],
    ["What we don't do", ["We don't try to work out who you are, your ethnicity, your health or your body measurements from a photo. We don't sell your data. We don't train models on your photographs. If that ever changes, it would apply only to people who turned on the separate setting."]],
    ["Who helps us run this", ["Anthropic for AI styling, fal.ai for image generation, Razorpay for payments, a database host for your data and private images, and our website hosting and email providers. Pictures on our public pages and in the shop load from other companies' servers, which can see your IP address."]],
    ["Cookies", ["One, which keeps you logged in. No advertising or analytics cookies. Razorpay may set its own when you open the payment window."]],
    ["Your choices", ["Download your data, change how long photos are kept, or delete your account in Settings. Deleting your account removes your files and data straight away. Copies in database backups disappear as those backups expire. Basic payment records may be kept without your profile where the law requires it."]],
  ]} />;
}
