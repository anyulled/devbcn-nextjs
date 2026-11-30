"use client";

import { useCallback, useEffect, useState } from "react";

const KEYPAD_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const PIN_LENGTH = 4;

export interface PinKeypadProps {
  onSubmitPin: (pin: string) => Promise<void>;
  submitting?: boolean;
  errorMessage?: string | null;
}

export default function PinKeypad({ onSubmitPin, submitting = false, errorMessage = null }: PinKeypadProps) {
  const [pin, setPin] = useState<string>("");

  const submitValue = useCallback(
    (nextPin: string) => {
      if (nextPin.length === PIN_LENGTH && !submitting) {
        void onSubmitPin(nextPin);
      }
    },
    [onSubmitPin, submitting]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (submitting || pin.length >= PIN_LENGTH) {
        return;
      }
      const nextPin = `${pin}${digit}`;
      setPin(nextPin);
      if (nextPin.length === PIN_LENGTH) {
        submitValue(nextPin);
      }
    },
    [pin, submitValue, submitting]
  );

  const removeLastDigit = useCallback(() => {
    if (submitting || pin.length === 0) {
      return;
    }
    setPin((prev) => prev.slice(0, -1));
  }, [pin.length, submitting]);

  const clearPin = useCallback(() => {
    if (submitting) {
      return;
    }
    setPin("");
  }, [submitting]);

  useEffect(() => {
    if (errorMessage) {
      setPin("");
    }
  }, [errorMessage]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) {
        event.preventDefault();
        appendDigit(event.key);
        return;
      }
      if (event.key === "Backspace") {
        event.preventDefault();
        removeLastDigit();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        clearPin();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [appendDigit, clearPin, removeLastDigit]);

  return (
    <div className="scanner-card scanner-pin-container">
      <h1 className="h4 text-center mb-0">DevBcn Volunteer PIN</h1>
      <p className="scanner-muted text-center mb-0">Enter the 4-digit check-in desk passcode</p>

      <div className="scanner-pin-dots" aria-label={`Entered ${pin.length} of ${PIN_LENGTH} digits`}>
        {Array.from({ length: PIN_LENGTH }).map((_, index) => (
          <span key={index} className={`scanner-pin-dot ${index < pin.length ? "scanner-pin-dot--filled" : ""}`} data-testid={`pin-dot-${index}`} />
        ))}
      </div>

      {errorMessage ? (
        <div className="scanner-error-banner" role="alert" data-testid="pin-error">
          {errorMessage}
        </div>
      ) : null}

      <div className="scanner-pin-grid">
        {KEYPAD_DIGITS.map((digit) => (
          <button key={digit} type="button" className="scanner-pin-key" onClick={() => appendDigit(digit)} disabled={submitting} aria-label={`Digit ${digit}`}>
            {digit}
          </button>
        ))}

        <button type="button" className="scanner-pin-key" onClick={clearPin} disabled={submitting || pin.length === 0} aria-label="Clear PIN">
          Clear
        </button>

        <button type="button" className="scanner-pin-key" onClick={() => appendDigit("0")} disabled={submitting} aria-label="Digit 0">
          0
        </button>

        <button type="button" className="scanner-pin-key" onClick={removeLastDigit} disabled={submitting || pin.length === 0} aria-label="Backspace">
          Del
        </button>
      </div>
    </div>
  );
}
