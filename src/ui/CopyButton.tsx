import { useEffect, useRef, useState } from 'react';

export interface CopyButtonProps {
  label: string;
  className?: string;
  disabled?: boolean;
  onCopy: () => void | Promise<void>;
}

/**
 * Copy button that shows "Copied" for 2 seconds after activation.
 */
export function CopyButton({
  label,
  className = 'btn btn-copy btn-sm',
  disabled = false,
  onCopy,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function handleClick() {
    void onCopy();
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 2000);
  }

  return (
    <button
      type="button"
      className={`${className}${copied ? ' btn-copied' : ''}`}
      disabled={disabled}
      onClick={handleClick}
    >
      {copied ? 'Copied' : label}
    </button>
  );
}
