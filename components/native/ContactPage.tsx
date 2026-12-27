"use client";

import { useState } from "react";
import Link from "next/link";
import { Section, Closing, inline } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { ContactCopy } from "@/lib/content";

type Status = "idle" | "pending" | "ok" | "error";

type ContactSection = NonNullable<ContactCopy["sections"]>[number] & {
  items?: Array<string | { title?: string; body?: string }>;
};

function QuietItems({ items }: { items: NonNullable<ContactSection["items"]> }) {
  return (
    <ul className="rm-quiet-list">
      {items.map((item, index) => {
        const title = typeof item === "string" ? "" : (item.title ?? "");
        const body = typeof item === "string" ? item : (item.body ?? "");
        return (
          <li key={index}>
            {title ? <strong>{inline(title)}</strong> : null}
            {title && body ? " — " : null}
            {inline(body)}
          </li>
        );
      })}
    </ul>
  );
}

export default function ContactPage({
  h1,
  heroText,
  sections,
  activePath,
}: {
  h1: string;
  heroText: string;
  sections: ContactSection[];
  activePath: string;
}) {
  const t = uiStringsFor("en");
  const [status, setStatus] = useState<Status>("idle");
  const [statusText, setStatusText] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email || !message) {
      setStatus("error");
      setStatusText(t.contactError);
      return;
    }
    setStatus("pending");
    setStatusText(t.contactPending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setStatus("ok");
      setStatusText(t.contactOk);
      form.reset();
    } catch {
      setStatus("error");
      setStatusText(t.contactError);
    }
  }

  return (
    <>
      <Section id="contact-head" level={1} title={h1} lead={heroText} />

      {sections.map((section) => (
        <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
          {section.items?.length ? <QuietItems items={section.items} /> : null}
        </Section>
      ))}

      <Section id="form">
        <div className="rm-form-card">
          <form data-shipsite-contact onSubmit={submit} noValidate={false}>
            <div className="rm-field">
              <label htmlFor="contact-email">Email for the reply</label>
              <input
                id="contact-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </div>
            <div className="rm-field">
              <label htmlFor="contact-message">Message</label>
              <textarea
                id="contact-message"
                name="message"
                required
                placeholder="Tell us what happened, with the file name and what you expected."
              />
            </div>
            <button type="submit" className="ss-primary" aria-busy={status === "pending"}>
              {status === "pending" ? t.contactPending : "Send message"}
            </button>
            <p
              data-shipsite-status
              role="status"
              aria-live="polite"
              className="rm-form-status"
              data-state={status}
            >
              {statusText}
            </p>
          </form>
        </div>
      </Section>

      <Closing
        title="Go back to the audit tool."
        action={<Link className="ss-primary" href={activePath}>{t.backToTool}</Link>}
      />
    </>
  );
}
