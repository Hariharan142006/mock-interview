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
import { Check, ChevronDown, Search } from 'lucide-react';
import { cn } from '@mock/utils';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
  placeholder?: string;
}

interface ParsedOption {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
}

function getNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getNodeText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return getNodeText(node.props.children);
  }
  return '';
}

function extractOptions(children: React.ReactNode, group?: string): ParsedOption[] {
  const result: ParsedOption[] = [];

  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;

    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...extractOptions(fragProps.children, group));
      return;
    }

    if (child.type === 'optgroup') {
      const optGroupProps = child.props as { label?: string; children?: React.ReactNode };
      result.push(...extractOptions(optGroupProps.children, optGroupProps.label));
      return;
    }

    if (child.type === 'option') {
      const optProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      const label = getNodeText(optProps.children).trim() || String(optProps.value ?? '');
      const value =
        optProps.value !== undefined && optProps.value !== null ? String(optProps.value) : label;
      result.push({
        value,
        label,
        disabled: Boolean(optProps.disabled),
        group,
      });
    }
  });

  return result;
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: 'top' | 'bottom';
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      hasError = false,
      placeholder,
      className,
      children,
      value,
      defaultValue,
      onChange,
      disabled = false,
      required,
      id,
      name,
      'aria-label': ariaLabel,
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const controlId = id ?? generatedId;
    const listboxId = `${controlId}-listbox`;

    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const options = useMemo(() => extractOptions(children), [children]);

    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState<string>(() => {
      if (defaultValue !== undefined) return String(defaultValue);
      return options.find((o) => !o.disabled)?.value ?? '';
    });

    const currentValue = isControlled ? String(value ?? '') : uncontrolledValue;

    const [open, setOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const [coords, setCoords] = useState<MenuCoords | null>(null);

    const selectedOption = useMemo(
      () => options.find((o) => o.value === currentValue),
      [options, currentValue]
    );

    const showSearch = options.length >= 8;

    const filteredOptions = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return options;
      return options.filter(
        (o) => o.label.toLowerCase().includes(q) || o.group?.toLowerCase().includes(q)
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
      const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;

      const desiredWidth = Math.max(rect.width, 190);
      const maxWidth = Math.min(viewportW - 24, Math.max(rect.width, 340));
      const menuWidth = Math.min(desiredWidth, maxWidth);
      const left = Math.max(12, Math.min(rect.left, viewportW - menuWidth - 12));

      if (openAbove) {
        setCoords({
          left,
          width: menuWidth,
          bottom: viewportH - rect.top + 6,
          maxHeight: Math.max(140, Math.min(280, spaceAbove - 8)),
          placement: 'top',
        });
      } else {
        setCoords({
          left,
          width: menuWidth,
          top: rect.bottom + 6,
          maxHeight: Math.max(140, Math.min(280, spaceBelow - 8)),
          placement: 'bottom',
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
        setHighlightedIndex(-1);
        return;
      }

      const activeIdx = filteredOptions.findIndex(
        (o) => o.value === currentValue && !o.disabled
      );
      const firstEnabled = filteredOptions.findIndex((o) => !o.disabled);
      setHighlightedIndex(activeIdx >= 0 ? activeIdx : firstEnabled);

      const handleReposition = () => updatePosition();
      window.addEventListener('resize', handleReposition);
      window.addEventListener('scroll', handleReposition, true);

      const handlePointerDown = (e: PointerEvent) => {
        const target = e.target as Node;
        if (
          wrapperRef.current?.contains(target) ||
          menuRef.current?.contains(target)
        ) {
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
    }, [open, currentValue, filteredOptions, showSearch, updatePosition]);

    useEffect(() => {
      if (!open || highlightedIndex < 0 || !listRef.current) return;
      const el = listRef.current.querySelector<HTMLElement>(
        `[data-opt-index="${highlightedIndex}"]`
      );
      el?.scrollIntoView({ block: 'nearest' });
    }, [open, highlightedIndex]);

    const commitValue = useCallback(
      (opt: ParsedOption) => {
        if (opt.disabled) return;
        if (!isControlled) {
          setUncontrolledValue(opt.value);
        }
        if (onChange) {
          const targetObj = {
            value: opt.value,
            name: name ?? '',
            id: controlId,
          };
          const syntheticEvent = {
            target: targetObj,
            currentTarget: targetObj,
            preventDefault: () => {},
            stopPropagation: () => {},
          } as unknown as React.ChangeEvent<HTMLSelectElement>;
          onChange(syntheticEvent);
        }
        setOpen(false);
        triggerRef.current?.focus();
      },
      [controlId, isControlled, name, onChange]
    );

    const moveHighlight = (delta: 1 | -1) => {
      if (filteredOptions.length === 0) return;
      let idx = highlightedIndex;
      for (let i = 0; i < filteredOptions.length; i++) {
        idx =
          idx < 0
            ? delta > 0
              ? 0
              : filteredOptions.length - 1
            : (idx + delta + filteredOptions.length) % filteredOptions.length;
        if (!filteredOptions[idx].disabled) {
          setHighlightedIndex(idx);
          return;
        }
      }
    };

    const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!open) {
          setOpen(true);
        } else {
          moveHighlight(1);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!open) {
          setOpen(true);
        } else {
          moveHighlight(-1);
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!open) {
          setOpen(true);
        } else if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
          commitValue(filteredOptions[highlightedIndex]);
        }
      } else if (e.key === 'Tab' && open) {
        setOpen(false);
      }
    };

    const hasCustomWidth = /\bw-\S+/.test(className ?? '');
    const displayLabel = selectedOption?.label ?? placeholder ?? options[0]?.label ?? 'Select...';

    // Track group headers inside filteredOptions
    let lastGroup: string | undefined;

    return (
      <div
        ref={wrapperRef}
        className={cn('relative inline-block', !hasCustomWidth && 'w-full', className)}
      >
        {/* Hidden native select preserves HTML5 required validation and optional ref compatibility */}
        <select
          ref={ref}
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          required={required}
          disabled={disabled}
          value={currentValue}
          onChange={() => {}}
          suppressHydrationWarning
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
          {...rest}
        >
          {children}
        </select>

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
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            'flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3.5 py-2 text-left text-sm text-zinc-900 shadow-2xs transition-all duration-150 focus:outline-none dark:bg-zinc-950/85 dark:text-zinc-100',
            disabled
              ? 'cursor-not-allowed bg-zinc-50 opacity-50 dark:bg-zinc-900'
              : 'cursor-pointer',
            hasError
              ? 'border-rose-500 focus:ring-2 focus:ring-rose-500/30'
              : open
                ? 'border-blue-500 ring-2 ring-blue-500/20 dark:border-blue-400 dark:ring-blue-400/20'
                : 'border-zinc-200 hover:border-zinc-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-800 dark:hover:border-zinc-700 dark:focus:border-blue-400'
          )}
        >
          <span
            className={cn(
              'min-w-0 flex-1 truncate',
              !selectedOption && 'text-zinc-400 dark:text-zinc-500'
            )}
          >
            {displayLabel}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 dark:text-zinc-500',
              open && 'rotate-180 text-blue-500 dark:text-blue-400'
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
                zIndex: 100,
              }}
              className={cn(
                'overflow-hidden rounded-xl border border-zinc-200/90 bg-white/95 shadow-xl shadow-zinc-950/10 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95 dark:shadow-black/50',
                coords.placement === 'top' ? 'origin-bottom' : 'origin-top'
              )}
            >
              {showSearch && (
                <div className="flex items-center gap-2 border-b border-zinc-100 px-2.5 py-2 dark:border-zinc-800">
                  <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        moveHighlight(1);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        moveHighlight(-1);
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
                          commitValue(filteredOptions[highlightedIndex]);
                        }
                      }
                    }}
                    placeholder="Filter options..."
                    className="w-full bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                </div>
              )}

              <div
                ref={listRef}
                id={listboxId}
                role="listbox"
                style={{ maxHeight: coords.maxHeight }}
                className="overflow-y-auto p-1.5"
              >
                {filteredOptions.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No matching options
                  </div>
                ) : (
                  filteredOptions.map((opt, idx) => {
                    const isSelected = opt.value === currentValue;
                    const isHighlighted = idx === highlightedIndex;
                    const showGroupHeader = Boolean(opt.group && opt.group !== lastGroup);
                    lastGroup = opt.group;

                    return (
                      <React.Fragment key={`${opt.group ?? 'root'}-${opt.value}-${idx}`}>
                        {showGroupHeader && (
                          <div className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                            {opt.group}
                          </div>
                        )}
                        <div
                          role="option"
                          aria-selected={isSelected}
                          aria-disabled={opt.disabled}
                          data-opt-index={idx}
                          onMouseEnter={() => {
                            if (!opt.disabled) setHighlightedIndex(idx);
                          }}
                          onMouseDown={(e) => {
                            // Keep focus behavior smooth and trigger commit immediately
                            e.preventDefault();
                          }}
                          onClick={() => commitValue(opt)}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors select-none',
                            opt.disabled
                              ? 'cursor-not-allowed text-zinc-400 opacity-50 dark:text-zinc-600'
                              : 'cursor-pointer',
                            isSelected
                              ? 'bg-blue-50/95 font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                              : isHighlighted && !opt.disabled
                                ? 'bg-zinc-100 text-zinc-950 dark:bg-zinc-800/90 dark:text-zinc-50'
                                : 'text-zinc-700 hover:bg-zinc-100/80 dark:text-zinc-200 dark:hover:bg-zinc-800/70'
                          )}
                        >
                          <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                          {isSelected && (
                            <Check
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400"
                            />
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  }
);

Select.displayName = 'Select';
