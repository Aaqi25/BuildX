import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface GlassSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface GlassSelectProps {
  id?: string;
  ariaLabel?: string;
  className?: string;
  value: string;
  placeholder?: string;
  options: readonly GlassSelectOption[];
  onChange: (value: string) => void;
}

interface MenuCoords {
  top: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  openUp: boolean;
}

/**
 * Custom Apple iOS Liquid Glass dropdown with a native <select> accessibility/form mirror.
 * Opens in a body portal so backdrop-filter glass never clips inside panel containers.
 */
export function GlassSelect({
  id,
  ariaLabel,
  className = '',
  value,
  placeholder,
  options,
  onChange,
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<MenuCoords | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(-1);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const selectableOptions = useMemo(
    () => options.filter((opt) => !opt.disabled),
    [options],
  );

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value && !opt.disabled),
    [options, value],
  );

  const displayLabel = selectedOption?.label ?? placeholder ?? options[0]?.label ?? '';
  const isFullWidth = className.includes('select-control-full');

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const minWidth = Math.max(rect.width, 196);
    const spaceBelow = viewportHeight - rect.bottom - 14;
    const spaceAbove = rect.top - 14;
    const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(290, openUp ? spaceAbove : spaceBelow));
    const maxLeft = Math.max(12, viewportWidth - minWidth - 12);
    const left = Math.min(Math.max(12, rect.left), maxLeft);
    const top = openUp ? rect.top - 8 : rect.bottom + 8;

    setMenuCoords({ top, left, minWidth, maxHeight, openUp });
  }, []);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setFocusedIndex(-1);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const openMenu = useCallback(() => {
    updateMenuPosition();
    const currentIdx = selectableOptions.findIndex((opt) => opt.value === value);
    setFocusedIndex(currentIdx >= 0 ? currentIdx : 0);
    setOpen(true);
  }, [selectableOptions, updateMenuPosition, value]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setFocusedIndex((prev) =>
          selectableOptions.length === 0 ? -1 : (prev + 1) % selectableOptions.length,
        );
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setFocusedIndex((prev) =>
          selectableOptions.length === 0
            ? -1
            : (prev - 1 + selectableOptions.length) % selectableOptions.length,
        );
      } else if (event.key === 'Enter' && focusedIndex >= 0) {
        const chosen = selectableOptions[focusedIndex];
        if (chosen) {
          event.preventDefault();
          onChange(chosen.value);
          closeMenu(true);
        }
      }
    }

    function handleViewportChange() {
      updateMenuPosition();
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [closeMenu, focusedIndex, onChange, open, selectableOptions, updateMenuPosition]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  return (
    <div
      ref={wrapRef}
      className={`glass-select-wrap${isFullWidth ? ' glass-select-wrap-full' : ''}`}
    >
      <select
        id={id}
        aria-label={ariaLabel}
        tabIndex={-1}
        className="glass-select-native"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {placeholder !== undefined ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>

      <button
        ref={triggerRef}
        type="button"
        className={`select-control glass-select-trigger${open ? ' glass-select-trigger-open' : ''} ${className}`.trim()}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            openMenu();
          }
        }}
      >
        <span className="glass-select-label">{displayLabel}</span>
        <svg
          aria-hidden="true"
          className="glass-select-chevron"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && menuCoords && portalTarget
        ? createPortal(
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel ?? displayLabel}
              className={`glass-select-menu${menuCoords.openUp ? ' glass-select-menu-up' : ''}`}
              style={{
                top: `${menuCoords.top}px`,
                left: `${menuCoords.left}px`,
                minWidth: `${menuCoords.minWidth}px`,
                maxHeight: `${menuCoords.maxHeight}px`,
              }}
            >
              {selectableOptions.map((opt, index) => {
                const isSelected = opt.value === value;
                const isFocused = index === focusedIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`glass-select-option${isSelected ? ' glass-select-option-selected' : ''}${isFocused ? ' glass-select-option-focused' : ''}`}
                    onMouseEnter={() => setFocusedIndex(index)}
                    onClick={() => {
                      onChange(opt.value);
                      closeMenu(true);
                    }}
                  >
                    <span className="glass-select-option-text">{opt.label}</span>
                    {isSelected ? (
                      <svg
                        aria-hidden="true"
                        className="glass-select-check"
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    ) : null}
                  </button>
                );
              })}
            </div>,
            portalTarget,
          )
        : null}
    </div>
  );
}
