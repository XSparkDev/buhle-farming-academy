import { useState, type InputHTMLAttributes } from "react";

/** A password box with an eye button that shows or hides what is typed. */
export function PasswordInput({ className = "", ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative flex">
      <input {...props} type={shown ? "text" : "password"} className={`w-full min-w-0 pr-12 ${className}`} />
      <button
        type="button"
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        title={shown ? "Hide password" : "Show password"}
        onClick={() => setShown((value) => !value)}
        className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-full text-ink-soft/50 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-butter-dark"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </span>
  );
}
