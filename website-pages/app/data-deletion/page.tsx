// Data deletion instructions for pulseinternationalai.com/data-deletion
// Copy this file into your website project as: app/data-deletion/page.tsx
// (or src/app/data-deletion/page.tsx if your website uses a "src" folder).
import type { Metadata } from "next";

// ✏️ Keep the same email as on the privacy page.
const CONTACT_EMAIL = "labsutx@gmail.com";

export const metadata: Metadata = {
  title: "Delete Your Data | Pulse International",
  description: "How to ask Pulse International to delete your information.",
};

export default function DataDeletionPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-bold text-gray-900">How to delete your data</h1>
      <p className="mt-6 text-gray-700 leading-relaxed">
        If you have messaged Pulse International on WhatsApp, Facebook Messenger or Instagram, you can ask us to delete
        your conversations and the details you shared with us at any time.
      </p>

      <h2 className="mt-10 text-xl font-semibold text-gray-900">Send us a request</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-6 text-gray-700 leading-relaxed">
        <li>
          Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}?subject=Data%20deletion%20request`} className="text-blue-600 underline">
            {CONTACT_EMAIL}
          </a>{" "}
          with the subject <strong>&quot;Data deletion request&quot;</strong>.
        </li>
        <li>
          Tell us which app you used to contact us (WhatsApp, Messenger or Instagram) and your name on that app. For
          WhatsApp, include your phone number.
        </li>
        <li>You can also type &quot;delete my data&quot; in the chat, and our team will handle it.</li>
      </ol>

      <h2 className="mt-10 text-xl font-semibold text-gray-900">What happens next</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6 text-gray-700 leading-relaxed">
        <li>We confirm your request, and may ask a question to make sure the request really comes from you.</li>
        <li>
          Within <strong>30 days</strong> we delete your messages, your answers to our questions and your contact
          details from our systems, and we email you when it is done.
        </li>
        <li>
          We only keep something if the law requires it. Messages also stay in your own app and on Meta&apos;s
          platforms, where you can delete them yourself.
        </li>
      </ul>

      <p className="mt-10 text-gray-700">
        See our{" "}
        <a href="/privacy" className="text-blue-600 underline">
          Privacy Policy
        </a>{" "}
        for more about how we handle your information.
      </p>
    </main>
  );
}
