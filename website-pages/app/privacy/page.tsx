// Privacy policy for pulseinternationalai.com/privacy
// Copy this file into your website project as: app/privacy/page.tsx
// (or src/app/privacy/page.tsx if your website uses a "src" folder).
import type { Metadata } from "next";

// ✏️ Check these before publishing.
const CONTACT_EMAIL = "labsutx@gmail.com";
const LOCATION = "Colombo, Sri Lanka";
const LAST_UPDATED = "16 December 2026";

export const metadata: Metadata = {
  title: "Privacy Policy | Pulse International",
  description: "How Pulse International collects, uses and protects your information.",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
      <div className="mt-3 space-y-3 text-gray-700 leading-relaxed">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-bold text-gray-900">Privacy Policy</h1>
      <p className="mt-2 text-sm text-gray-500">Last updated: {LAST_UPDATED}</p>

      <p className="mt-6 text-gray-700 leading-relaxed">
        Pulse International (&quot;we&quot;, &quot;us&quot;) is based in {LOCATION}. This policy explains what
        information we collect when you contact us through our website, WhatsApp, Facebook Messenger or Instagram,
        including when you chat with our automated assistant, and how we use and protect it.
      </p>

      <Section title="1. Information we collect">
        <p>When you message us, we receive and store:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Your name and profile name as shown on WhatsApp, Messenger or Instagram.</li>
          <li>Your WhatsApp phone number, or the ID that Messenger or Instagram gives us for your account.</li>
          <li>The messages you send us and our replies, with the date and time.</li>
          <li>
            Answers you give to our questions, such as your name, the service you are interested in, a phone number
            and the best time to contact you.
          </li>
          <li>Your preferred language (English, Sinhala or Tamil).</li>
        </ul>
        <p>We do not ask for passwords, card numbers or bank details in chat. Please do not send them.</p>
      </Section>

      <Section title="2. How we use your information">
        <ul className="list-disc space-y-1 pl-6">
          <li>To answer your questions and reply on the same app you used to contact us.</li>
          <li>To pass your enquiry to a member of our team, who may contact you.</li>
          <li>To keep a record of our conversation so we do not ask you the same things again.</li>
          <li>To improve our answers and services.</li>
        </ul>
        <p>We do not sell your information, and we do not use it for advertising.</p>
      </Section>

      <Section title="3. Automated assistant (AI)">
        <p>
          Many replies are written automatically by an AI assistant, using only information about our own services. To
          do this, the text of your messages is sent to an AI service provider, which processes it on our behalf to
          produce a reply. You can ask to speak to a person at any time, and our team can see the conversation.
        </p>
      </Section>

      <Section title="4. Who we share information with">
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Meta</strong> (WhatsApp, Messenger, Instagram): messages travel through Meta&apos;s platforms, and
            their own privacy policies apply to your use of those apps.
          </li>
          <li>
            <strong>Service providers</strong> who help us run the assistant, such as our AI provider and our hosting
            provider. They may only use your information to provide their service to us.
          </li>
          <li>Authorities, if the law requires it.</li>
        </ul>
      </Section>

      <Section title="5. How long we keep it">
        <p>
          We keep conversations and enquiry details for as long as needed to help you and follow up on your enquiry,
          and for no longer than 2 years after your last message, unless the law requires us to keep them longer. You
          can ask us to delete them sooner (see below).
        </p>
      </Section>

      <Section title="6. Security">
        <p>
          Your information is stored on secured servers. Access is limited to our team members who need it to help
          you. No system is completely secure, but we take reasonable steps to protect your information.
        </p>
      </Section>

      <Section title="7. Your choices and rights">
        <ul className="list-disc space-y-1 pl-6">
          <li>Ask for a copy of the information we hold about you.</li>
          <li>Ask us to correct it.</li>
          <li>
            Ask us to delete it. See our{" "}
            <a href="/data-deletion" className="text-blue-600 underline">
              data deletion instructions
            </a>
            .
          </li>
          <li>Stop messaging us at any time.</li>
        </ul>
        <p>
          To do any of these, email us at{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-blue-600 underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Section>

      <Section title="8. Children">
        <p>Our services are meant for businesses and adults. We do not knowingly collect information from children under 13.</p>
      </Section>

      <Section title="9. Changes to this policy">
        <p>If we change this policy, we will update it on this page and change the date at the top.</p>
      </Section>

      <Section title="10. Contact us">
        <p>
          Pulse International, {LOCATION}
          <br />
          Email:{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-blue-600 underline">
            {CONTACT_EMAIL}
          </a>
        </p>
      </Section>
    </main>
  );
}
