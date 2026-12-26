'use client';

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@mock/utils';

export interface MultiSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  disabled?: boolean;
}

export interface MultiSelectProps {
  id?: string;
  options: MultiSelectOption[];
  value: string[];
  onChange: (nextValues: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  hasError?: boolean;
  className?: string;
  'aria-label'?: string;
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

export const MultiSelect: React.FC<MultiSelectProps> = ({
  id,
  options,
  value,
  onChange,
  placeholder = 'Select options...',
  searchPlaceholder = 'Search...',
  emptyMessage = 'No options found.',
  disabled = false,
  hasError = false,
  className,
  'aria-label': ariaLabel,
}) => {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listboxId = `${controlId}-listbox`;

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const selectedSet = useMemo(() => new Set(value), [value]);
  const selectedOptions = useMemo(
    () => options.filter((o) => selectedSet.has(o.value)),
    [options, selectedSet]
  );

  const showSearch = options.length >= 5;

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel ? o.sublabel.toLowerCase().includes(q) : false)
    );
  }, [options, searchQuery]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;

    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow;

    const menuWidth = Math.min(Math.max(rect.width, 240), viewportW - 24);
    const left = Math.max(12, Math.min(rect.left, viewportW - menuWidth - 12));

    if (openAbove) {
      setCoords({
        left,
        width: menuWidth,
        bottom: viewportH - rect.top + 6,
        maxHeight: Math.max(150, Math.min(280, spaceAbove - 54)),
      });
    } else {
      setCoords({
        left,
        width: menuWidth,
        top: rect.bottom + 6,
        maxHeight: Math.max(150, Math.min(280, spaceBelow - 54)),
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, filteredOptions.length]);

  useEffect(() => {
    if (!open) {
      setSearchQuery('');
      return;
    }

    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (wrapperRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleCaptureEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleCaptureEscape, true);

    if (showSearch) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleCaptureEscape, true);
    };
  }, [open, showSearch, updatePosition]);

  const toggleOption = (optValue: string, optDisabled?: boolean) => {
    if (optDisabled) return;
    if (selectedSet.has(optValue)) {
      onChange(value.filter((v) => v !== optValue));
    } else {
      onChange([...value, optValue]);
    }
  };

  const enabledOptions = useMemo(() => options.filter((o) => !o.disabled), [options]);

  const triggerText = useMemo(() => {
    if (selectedOptions.length === 0) return placeholder;
    if (selectedOptions.length === 1) return selectedOptions[0].label;
    return `${selectedOptions[0].label} + ${selectedOptions.length - 1} more`;
  }, [selectedOptions, placeholder]);

  return (
    <div ref={wrapperRef} className={cn('relative w-full', className)}>
      <button
        ref={triggerRef}
        id={controlId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        suppressHydrationWarning
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2 text-left text-sm text-zinc-900 shadow-2xs transition-all duration-150 focus:outline-none dark:bg-zinc-950/85 dark:text-zinc-100',
          disabled ? 'cursor-not-allowed bg-zinc-50 opacity-50 dark:bg-zinc-900' : 'cursor-pointer',
          hasError
            ? 'border-rose-500 focus:ring-2 focus:ring-rose-500/30'
            : open
              ? 'border-teal-500 ring-2 ring-teal-500/20 dark:border-teal-400 dark:ring-teal-400/20'
              : 'border-zinc-200 hover:border-zinc-300 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-zinc-800 dark:hover:border-zinc-700 dark:focus:border-teal-400'
        )}
      >
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            selectedOptions.length === 0 && 'text-zinc-400 dark:text-zinc-500'
          )}
        >
          {triggerText}
        </span>

        {selectedOptions.length > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
            {selectedOptions.length}
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear selection"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              className="rounded-full p-0.5 hover:bg-teal-200/70 dark:hover:bg-teal-500/30"
            >
              <X className="h-2.5 w-2.5" />
            </span>
          </span>
        )}

        <ChevronDown
          aria-hidden="true"
          className={cn(
            'h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 dark:text-zinc-500',
            open && 'rotate-180 text-teal-600 dark:text-teal-400'
          )}
        />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
              zIndex: 110,
            }}
            className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white/95 shadow-xl shadow-zinc-950/10 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95 dark:shadow-black/50"
          >
            {showSearch && (
              <div className="flex items-center gap-2 border-b border-zinc-100 px-2.5 py-2 dark:border-zinc-800">
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>
            )}

            {options.length > 0 && (
              <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-3 py-1.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950/60">
                <span className="font-medium text-zinc-500 dark:text-zinc-400">
                  {selectedOptions.length} of {options.length} selected
                </span>
                <div className="flex items-center gap-2">
                  {enabledOptions.length > 0 && selectedOptions.length < enabledOptions.length && (
                    <button
                      type="button"
                      onClick={() => onChange(enabledOptions.map((o) => o.value))}
                      className="font-semibold text-teal-600 hover:underline dark:text-teal-400"
                    >
                      Select all
                    </button>
                  )}
                  {selectedOptions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChange([])}
                      className="font-semibold text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              id={listboxId}
              role="listbox"
              aria-multiselectable="true"
              style={{ maxHeight: coords.maxHeight }}
              className="overflow-y-auto p-1.5"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  {emptyMessage}
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = selectedSet.has(opt.value);
                  return (
                    <div
                      key={opt.value}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={opt.disabled}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => toggleOption(opt.value, opt.disabled)}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors select-none',
                        opt.disabled
                          ? 'cursor-not-allowed text-zinc-400 opacity-50 dark:text-zinc-600'
                          : 'cursor-pointer',
                        isSelected
                          ? 'bg-teal-50/90 text-zinc-950 dark:bg-teal-500/15 dark:text-zinc-50'
                          : 'text-zinc-700 hover:bg-zinc-100/80 dark:text-zinc-200 dark:hover:bg-zinc-800/70'
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                          isSelected
                            ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500'
                            : 'border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950'
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">{opt.label}</p>
                        {opt.sublabel && (
                          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {opt.sublabel}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

MultiSelect.displayName = 'MultiSelect';
