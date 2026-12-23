import { useState } from "react";
import Link from "next/link";
import { Section, Cards, Closing } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import type { ContactPageCopy } from "@/lib/content";
import type { Route } from "@/lib/site-config";

type Status = "idle" | "pending" | "ok" | "error";

export default function ContactPage({
  copy,
  activePath,
}: {
  copy: ContactPageCopy;
  activePath: Route;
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
      <Section id="contact-head" level={1} title={copy.h1} lead={copy.heroText} />

      <Section id="reach" title={copy.sections[0]?.title} lead={copy.sections[0]?.body}>
        <div className="rm-contact-grid">
          <Cards
            cards={copy.channels.map((channel) => ({
              title: channel.title,
              body: channel.body,
            }))}
          />
        </div>
      </Section>

      <Section id="form" title={copy.form.title}>
        <div className="rm-form-card">
          <h3>{copy.form.heading}</h3>
          <p>{copy.form.note}</p>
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

      <Section id="before" title={copy.sections[2]?.title} lead={copy.sections[2]?.body}>
        <ul className="rm-quiet-list">
          {(copy.sections[2]?.items ?? []).map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      </Section>

      <Closing>
        <p>Go back to the audit tool.</p>
        <Link className="ss-primary" href={activePath}>
          {t.backToTool}
        </Link>
      </Closing>
    </>
  );
}
