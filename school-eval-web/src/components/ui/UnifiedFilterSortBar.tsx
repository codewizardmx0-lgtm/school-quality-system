import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  Check,
  RotateCcw,
} from 'lucide-react';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterSectionConfig {
  id: string;
  label: string;
  mode?: 'multi' | 'single';
  searchable?: boolean;
  options: FilterOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
}

export interface SortOptionConfig {
  key: string;
  label: string;
  defaultDirection?: 'asc' | 'desc';
}

export interface QuickToggleConfig {
  id: string;
  label: string;
  active: boolean;
  onToggle: () => void;
  icon?: React.ReactNode;
  count?: number;
}

export interface ActiveChipItem {
  id: string;
  label: string;
  onRemove: () => void;
}

interface UnifiedFilterSortBarProps {
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filterSections?: FilterSectionConfig[];
  sortOptions?: SortOptionConfig[];
  sortKey?: string;
  sortDirection?: 'asc' | 'desc';
  onSortChange?: (key: string, direction: 'asc' | 'desc') => void;
  quickToggles?: QuickToggleConfig[];
  extraActions?: React.ReactNode;
  activeChips?: ActiveChipItem[];
  onResetAll?: () => void;
  totalResultsCount?: number;
  compact?: boolean;
}

/**
 * شريط أدوات الفلترة والفرز الموحد عبر البوابات الخمس.
 * يجمع البحث + زر تصفية (Multi-select Popover) + زر فرز (Sort Menu) + أزرار تبديل خفيفة + Active Filter Chips.
 */
export const UnifiedFilterSortBar: React.FC<UnifiedFilterSortBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'بحث...',
  filterSections = [],
  sortOptions = [],
  sortKey,
  sortDirection = 'asc',
  onSortChange,
  quickToggles = [],
  extraActions,
  activeChips,
  onResetAll,
  totalResultsCount,
  compact = false,
}) => {
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [sectionSearch, setSectionSearch] = useState<Record<string, string>>({});

  const filterRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
      }
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setIsSortOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFilterOpen(false);
        setIsSortOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const activeFilterCount = useMemo(() => {
    return filterSections.reduce((sum, sec) => sum + sec.selectedValues.length, 0);
  }, [filterSections]);

  const computedChips = useMemo<ActiveChipItem[]>(() => {
    if (activeChips) return activeChips;
    const chips: ActiveChipItem[] = [];
    if (searchValue && searchValue.trim()) {
      chips.push({
        id: '__search__',
        label: `بحث: "${searchValue.trim()}"`,
        onRemove: () => onSearchChange?.(''),
      });
    }
    filterSections.forEach((sec) => {
      sec.selectedValues.forEach((val) => {
        const opt = sec.options.find((o) => o.value === val);
        chips.push({
          id: `${sec.id}:${val}`,
          label: `${sec.label}: ${opt?.label || val}`,
          onRemove: () => sec.onChange(sec.selectedValues.filter((v) => v !== val)),
        });
      });
    });
    quickToggles.forEach((qt) => {
      if (qt.active) {
        chips.push({
          id: `qt:${qt.id}`,
          label: qt.label,
          onRemove: qt.onToggle,
        });
      }
    });
    return chips;
  }, [activeChips, searchValue, onSearchChange, filterSections, quickToggles]);

  const activeSortOption = useMemo(
    () => sortOptions.find((o) => o.key === sortKey),
    [sortOptions, sortKey]
  );

  const handleToggleOption = (section: FilterSectionConfig, val: string) => {
    const mode = section.mode || 'multi';
    if (mode === 'single') {
      if (section.selectedValues.includes(val)) {
        section.onChange([]);
      } else {
        section.onChange([val]);
      }
      return;
    }
    if (section.selectedValues.includes(val)) {
      section.onChange(section.selectedValues.filter((v) => v !== val));
    } else {
      section.onChange([...section.selectedValues, val]);
    }
  };

  const handleResetFiltersOnly = () => {
    filterSections.forEach((sec) => sec.onChange([]));
    quickToggles.forEach((qt) => {
      if (qt.active) qt.onToggle();
    });
    onResetAll?.();
  };

  const hasAnyResettable =
    computedChips.length > 0 || activeFilterCount > 0 || Boolean(searchValue?.trim());

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: '14px',
        padding: compact ? '10px 12px' : '12px 16px',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
      }}
    >
      {/* الصف الرئيسي لشريط الأدوات */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        {/* حقل البحث (مرن ومحكوم العرض لتجنب كسر الأزرار على 1280x800) */}
        {onSearchChange && (
          <div
            style={{
              position: 'relative',
              flex: '1 1 220px',
              minWidth: '200px',
              maxWidth: '360px',
            }}
          >
            <Search
              size={15}
              style={{
                position: 'absolute',
                right: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#94A3B8',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              value={searchValue || ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              style={{
                width: '100%',
                padding: '8px 36px 8px 32px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                backgroundColor: '#F8FAFC',
                fontSize: '13px',
                color: '#0F172A',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                title="مسح البحث"
                style={{
                  position: 'absolute',
                  left: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#94A3B8',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {/* مجموعة أزرار التصفية والفرز والتبديلات السريعة */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            marginRight: onSearchChange ? undefined : 'auto',
          }}
        >
          {/* أزرار التبديل السريع للشاشات الخفيفة */}
          {quickToggles.map((qt) => (
            <button
              key={qt.id}
              type="button"
              onClick={qt.onToggle}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '10px',
                border: qt.active ? '1.5px solid var(--brand-primary)' : '1px solid #CBD5E1',
                backgroundColor: qt.active ? 'var(--brand-soft)' : '#FFFFFF',
                color: qt.active ? 'var(--brand-text)' : '#475569',
                fontSize: '12.5px',
                fontWeight: qt.active ? 800 : 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              {qt.icon}
              <span>{qt.label}</span>
              {qt.count !== undefined && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: '999px',
                    backgroundColor: qt.active ? 'var(--brand-primary)' : '#E2E8F0',
                    color: qt.active ? '#FFFFFF' : '#475569',
                  }}
                >
                  {qt.count}
                </span>
              )}
            </button>
          ))}

          {/* زر التصفية الشامل (Filter Popover) */}
          {filterSections.length > 0 && (
            <div ref={filterRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => {
                  setIsFilterOpen((prev) => !prev);
                  setIsSortOpen(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border:
                    activeFilterCount > 0 || isFilterOpen
                      ? '1.5px solid var(--brand-primary)'
                      : '1px solid #CBD5E1',
                  backgroundColor: activeFilterCount > 0 ? 'var(--brand-soft)' : '#FFFFFF',
                  color: activeFilterCount > 0 ? 'var(--brand-text)' : '#334155',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <SlidersHorizontal size={14} />
                <span>تصفية</span>
                {activeFilterCount > 0 && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      padding: '1px 7px',
                      borderRadius: '999px',
                      backgroundColor: 'var(--brand-primary)',
                      color: '#FFFFFF',
                    }}
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {isFilterOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    left: 0,
                    width: 'min(360px, 88vw)',
                    maxHeight: '440px',
                    display: 'flex',
                    flexDirection: 'column',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '14px',
                    boxShadow: '0 14px 32px rgba(15, 23, 42, 0.14)',
                    zIndex: 60,
                    overflow: 'hidden',
                  }}
                >
                  {/* رأس القائمة المنبثقة */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      backgroundColor: '#F8FAFC',
                      borderBottom: '1px solid #E2E8F0',
                    }}
                  >
                    <span style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                      خيارات التصفية
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={handleResetFiltersOnly}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#DC2626',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <RotateCcw size={12} />
                          إعادة ضبط
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsFilterOpen(false)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#64748B',
                          cursor: 'pointer',
                          padding: '2px',
                        }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>

                  {/* أقسام الفلاتر */}
                  <div
                    style={{
                      overflowY: 'auto',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '14px',
                    }}
                  >
                    {filterSections.map((sec) => {
                      const mode = sec.mode || 'multi';
                      const q = (sectionSearch[sec.id] || '').trim().toLowerCase();
                      const visibleOptions = q
                        ? sec.options.filter((o) => o.label.toLowerCase().includes(q))
                        : sec.options;

                      return (
                        <div
                          key={sec.id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            paddingBottom: '10px',
                            borderBottom: '1px dashed #E2E8F0',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <span style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
                              {sec.label}
                            </span>
                            {mode === 'multi' && sec.options.length > 1 && (
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                  type="button"
                                  onClick={() => sec.onChange(sec.options.map((o) => o.value))}
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: 'var(--brand-primary)',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  تحديد الكل
                                </button>
                                {sec.selectedValues.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => sec.onChange([])}
                                    style={{
                                      border: 'none',
                                      background: 'transparent',
                                      color: '#64748B',
                                      fontSize: '11px',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    مسح
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {sec.searchable && sec.options.length > 5 && (
                            <input
                              type="text"
                              value={sectionSearch[sec.id] || ''}
                              onChange={(e) =>
                                setSectionSearch((prev) => ({ ...prev, [sec.id]: e.target.value }))
                              }
                              placeholder={`بحث في ${sec.label}...`}
                              style={{
                                width: '100%',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1px solid #E2E8F0',
                                backgroundColor: '#F8FAFC',
                                fontSize: '12px',
                                outline: 'none',
                                boxSizing: 'border-box',
                              }}
                            />
                          )}

                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '4px',
                              maxHeight: sec.searchable ? '150px' : undefined,
                              overflowY: sec.searchable ? 'auto' : undefined,
                            }}
                          >
                            {visibleOptions.map((opt) => {
                              const checked = sec.selectedValues.includes(opt.value);
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => handleToggleOption(sec, opt.value)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '6px 8px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    backgroundColor: checked ? 'var(--brand-soft)' : 'transparent',
                                    color: checked ? 'var(--brand-text)' : '#334155',
                                    fontSize: '12.5px',
                                    fontWeight: checked ? 700 : 500,
                                    cursor: 'pointer',
                                    textAlign: 'right',
                                  }}
                                >
                                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span
                                      style={{
                                        width: '16px',
                                        height: '16px',
                                        borderRadius: mode === 'single' ? '999px' : '4px',
                                        border: checked
                                          ? '1.5px solid var(--brand-primary)'
                                          : '1.5px solid #CBD5E1',
                                        backgroundColor: checked ? 'var(--brand-primary)' : '#FFFFFF',
                                        color: '#FFFFFF',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        flexShrink: 0,
                                      }}
                                    >
                                      {checked && <Check size={11} strokeWidth={3} />}
                                    </span>
                                    <span>{opt.label}</span>
                                  </span>
                                  {opt.count !== undefined && (
                                    <span
                                      style={{
                                        fontSize: '11px',
                                        color: '#64748B',
                                        fontWeight: 700,
                                      }}
                                    >
                                      {opt.count}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* تذييل القائمة */}
                  <div
                    style={{
                      padding: '8px 14px',
                      backgroundColor: '#F8FAFC',
                      borderTop: '1px solid #E2E8F0',
                      display: 'flex',
                      justifyContent: 'flex-end',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setIsFilterOpen(false)}
                      style={{
                        padding: '6px 16px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: 'var(--brand-primary)',
                        color: '#FFFFFF',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      تطبيق
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* زر الفرز الموحد (Sort Menu) */}
          {sortOptions.length > 0 && onSortChange && (
            <div ref={sortRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => {
                  setIsSortOpen((prev) => !prev);
                  setIsFilterOpen(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 13px',
                  borderRadius: '10px',
                  border: isSortOpen ? '1.5px solid var(--brand-primary)' : '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#334155',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <ArrowUpDown size={14} color="var(--brand-primary)" />
                <span>فرز{activeSortOption ? `: ${activeSortOption.label}` : ''}</span>
                {activeSortOption &&
                  (sortDirection === 'asc' ? (
                    <ArrowUp size={13} color="var(--brand-primary)" />
                  ) : (
                    <ArrowDown size={13} color="var(--brand-primary)" />
                  ))}
              </button>

              {isSortOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    left: 0,
                    width: '240px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '12px',
                    boxShadow: '0 12px 28px rgba(15, 23, 42, 0.14)',
                    padding: '6px',
                    zIndex: 60,
                  }}
                >
                  {sortOptions.map((opt) => {
                    const isSelected = opt.key === sortKey;
                    const nextDir: 'asc' | 'desc' = isSelected
                      ? sortDirection === 'asc'
                        ? 'desc'
                        : 'asc'
                      : opt.defaultDirection || 'desc';

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          onSortChange(opt.key, nextDir);
                          setIsSortOpen(false);
                        }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: isSelected ? 'var(--brand-soft)' : 'transparent',
                          color: isSelected ? 'var(--brand-text)' : '#334155',
                          fontSize: '12.5px',
                          fontWeight: isSelected ? 800 : 600,
                          cursor: 'pointer',
                          textAlign: 'right',
                        }}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px' }}>
                            {sortDirection === 'asc' ? 'تصاعدي' : 'تنازلي'}
                            {sortDirection === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {extraActions}
        </div>
      </div>

      {/* شريط الفلاتر النشطة (Active Filter Chips) */}
      {(computedChips.length > 0 || totalResultsCount !== undefined) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            paddingTop: '4px',
            borderTop: computedChips.length > 0 ? '1px solid #F1F5F9' : undefined,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
            {computedChips.map((chip) => (
              <span
                key={chip.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 10px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--brand-soft)',
                  border: '1px solid var(--brand-border)',
                  color: 'var(--brand-text)',
                  fontSize: '11.5px',
                  fontWeight: 700,
                }}
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  title="إزالة الفلتر"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--brand-primary)',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            ))}

            {hasAnyResettable && (
              <button
                type="button"
                onClick={handleResetFiltersOnly}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#64748B',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: '2px 6px',
                  textDecoration: 'underline',
                }}
              >
                مسح الكل
              </button>
            )}
          </div>

          {totalResultsCount !== undefined && (
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748B' }}>
              النتائج: {totalResultsCount}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
