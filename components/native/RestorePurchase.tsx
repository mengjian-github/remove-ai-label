"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RestoreState = "idle" | "busy" | "restored" | "none" | "error";

export function RestorePurchase() {
  const [state, setState] = useState<RestoreState>("idle");
  const [detail, setDetail] = useState("");
  const ranRef = useRef(false);

  const restore = useCallback(async () => {
    setState("busy");
    try {
      const res = await fetch("/api/pay/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        window.location.href = `/api/auth/google/start?returnTo=${encodeURIComponent("/pricing?restore=1")}`;
        return;
      }
      if (res.status === 409) {setState("none");setDetail("No unique verified purchase was found. Check the email on your receipt.");return;}
      if (!res.ok) {
        setState("error");
        setDetail("We could not check for purchases right now. Please try again.");
        return;
      }
      if (data.restored === true) {
        setState("restored");
        window.dispatchEvent(new Event("audit:restored"));
        setDetail(`Your ${data.tier || data.plan || "paid"} plan is active on this account.`);
      } else {
        setState("none");
        setDetail("No paid order matches this Google account's email yet.");
      }
    } catch {
      setState("error");
      setDetail("We could not reach the server. Please try again.");
    }
  }, []);

  useEffect(() => {
    if (ranRef.current) return;
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("restore") === "1") {
      ranRef.current = true;
      void restore();
    }
  }, [restore]);

  return (
    <div className="ss-restore-purchase">
      <p>
        Bought as a guest with your card? Sign in with the email you paid with to bring your plan to this device.
      </p>
      <button type="button" className="ss-secondary" data-shipsite-restore-purchase onClick={() => void restore()} disabled={state === "busy"}>
        {state === "busy" ? "Checking purchases…" : "Restore purchase"}
      </button>
      {state !== "idle" && state !== "busy" && <p role="status">{state === "restored" ? detail : detail}</p>}
    </div>
  );
}

export default RestorePurchase;
