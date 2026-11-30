"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import PinKeypad from "@/components/scanner/PinKeypad";
import { SCANNER_UNLOCK_STORAGE_KEY } from "@/lib/scanner/auth";

export default function ScannerLoginPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmitPin = useCallback(
    async (pin: string) => {
      setSubmitting(true);
      setErrorMessage(null);
      try {
        const response = await fetch("/api/scanner/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin }),
        });

        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          setErrorMessage(payload?.error || "Incorrect PIN. Try again.");
          return;
        }

        if (typeof window !== "undefined") {
          window.localStorage.setItem(SCANNER_UNLOCK_STORAGE_KEY, "true");
        }
        router.replace("/scanner");
        router.refresh();
      } catch {
        setErrorMessage("Network error verifying PIN");
      } finally {
        setSubmitting(false);
      }
    },
    [router]
  );

  return <PinKeypad onSubmitPin={handleSubmitPin} submitting={submitting} errorMessage={errorMessage} />;
}
