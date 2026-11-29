'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronDown, Grid2x2, Grid3x3, SlidersHorizontal, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { cn } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '../components/ui/sheet';
import { Switch } from '../components/ui/switch';
import { ProductCard } from './product-card';
import type { StoreProduct } from './types';

const SORTS = {
  featured: 'Рекомендуемые',
  'price-asc': 'Цена: по возрастанию',
  'price-desc': 'Цена: по убыванию',
  'title-asc': 'По алфавиту, А–Я',
} as const;
type SortKey = keyof typeof SORTS;

const GENDERS = [
  ['all', 'Все'],
  ['woman', 'Женское'],
  ['man', 'Мужское'],
] as const;

type Gender = (typeof GENDERS)[number][0];
interface Filters {
  gender: Gender;
  sizes: string[];
  colors: string[];
  /** Whole currency units as typed; empty = no bound. */
  priceFrom: string;
  priceTo: string;
  inStock: boolean;
}
const NO_FILTERS: Filters = { gender: 'all', sizes: [], colors: [], priceFrom: '', priceTo: '', inStock: false };

function matches(p: StoreProduct, f: Filters) {
  if (f.gender !== 'all' && p.gender !== f.gender && p.gender !== 'unisex') return false;
  if (f.colors.length && !p.colors.some((c) => f.colors.includes(c.name))) return false;
  const price = p.price.amountMinor / 100;
  if (f.priceFrom && price < Number(f.priceFrom)) return false;
  if (f.priceTo && price > Number(f.priceTo)) return false;
  // Size and stock together: "M in stock" means that size, not any size.
  const pool = f.sizes.length ? p.sizes.filter((s) => f.sizes.includes(s.label)) : p.sizes;
  if (f.sizes.length && pool.length === 0) return false;
  if (f.inStock && !pool.some((s) => s.inStock)) return false;
  return true;
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/**
 * Reference §2.10: title + count, sort / in-stock / filter / density toolbar; filters live in a side panel.
 * shortcut: filters the products already loaded for the page; phase 8 moves filtering to API query params.
 */
export function CollectionView({ title, products }: { title: string; products: StoreProduct[] }) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<SortKey>('featured');
  const [dense, setDense] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  const sizes = useMemo(() => [...new Set(products.flatMap((p) => p.sizes.map((s) => s.label)))], [products]);
  // "Default" is the neutral swatch of products without a Color option: not a colour to filter by.
  const colors = useMemo(() => {
    const byName = new Map(products.flatMap((p) => p.colors).filter((c) => c.name !== 'Default').map((c) => [c.name, c.hex]));
    return [...byName].map(([name, hex]) => ({ name, hex }));
  }, [products]);

  const visible = useMemo(() => {
    const list = products.filter((p) => matches(p, filters));
    if (sort === 'price-asc') list.sort((a, b) => a.price.amountMinor - b.price.amountMinor);
    if (sort === 'price-desc') list.sort((a, b) => b.price.amountMinor - a.price.amountMinor);
    if (sort === 'title-asc') list.sort((a, b) => a.title.localeCompare(b.title));
    return list;
  }, [products, filters, sort]);

  // Chips for everything set (except the in-stock switch, which stays in the toolbar).
  const chips: { label: string; clear: () => void }[] = [
    ...(filters.gender !== 'all' ? [{ label: GENDERS.find(([k]) => k === filters.gender)![1], clear: () => set({ gender: 'all' }) }] : []),
    ...filters.sizes.map((s) => ({ label: `Размер ${s}`, clear: () => set({ sizes: filters.sizes.filter((x) => x !== s) }) })),
    ...filters.colors.map((c) => ({ label: c, clear: () => set({ colors: filters.colors.filter((x) => x !== c) }) })),
    ...(filters.priceFrom || filters.priceTo
      ? [{ label: `Цена ${filters.priceFrom ? `от ${filters.priceFrom}` : ''} ${filters.priceTo ? `до ${filters.priceTo}` : ''}`.trim(), clear: () => set({ priceFrom: '', priceTo: '' }) }]
      : []),
  ];
  const minPrice = Math.floor(Math.min(...products.map((p) => p.price.amountMinor)) / 100);
  const maxPrice = Math.ceil(Math.max(...products.map((p) => p.price.amountMinor)) / 100);
  const chip = (on: boolean) =>
    cn('label-xs rounded-full border px-3.5 py-2 transition-colors', on ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground');

  return (
    <div className="px-page pt-10">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-border pb-6">
        <div>
          <h1 className="title-xl text-4xl sm:text-6xl">{title}</h1>
          <p className="label-xs mt-2 text-muted-foreground">Товаров: {visible.length}</p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {/* Own menu instead of a native <select>: the OS list ignores the theme (unreadable in dark mode). */}
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger className="label-xs group flex items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="text-muted-foreground">Сортировка</span>
              <span className="font-bold">{SORTS[sort]}</span>
              <ChevronDown className="size-3 transition-transform group-data-[state=open]:rotate-180" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                className="z-50 min-w-48 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg animate-in fade-in zoom-in-95"
              >
                <DropdownMenu.RadioGroup value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                  {Object.entries(SORTS).map(([k, v]) => (
                    <DropdownMenu.RadioItem
                      key={k}
                      value={k}
                      className="label-xs flex cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2.5 outline-none data-[highlighted]:bg-secondary data-[state=checked]:font-bold"
                    >
                      {v}
                      <DropdownMenu.ItemIndicator>
                        <Check className="size-3.5" />
                      </DropdownMenu.ItemIndicator>
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          <label className="label-xs flex items-center gap-2">
            В наличии
            <Switch checked={filters.inStock} onCheckedChange={(inStock) => set({ inStock })} aria-label="Только в наличии" />
          </label>
          <button type="button" onClick={() => setPanelOpen(true)} aria-haspopup="dialog" className="label-xs flex items-center gap-1.5 hover:opacity-60">
            <SlidersHorizontal className="size-3.5" /> Фильтр
            {chips.length > 0 && (
              <span className="ml-0.5 inline-flex size-4 items-center justify-center rounded-full bg-foreground text-[9px] text-background tabular-nums">{chips.length}</span>
            )}
          </button>
          <div className="flex items-center gap-1 max-sm:hidden" role="group" aria-label="Плотность сетки">
            <button type="button" aria-pressed={dense} aria-label="Четыре колонки" onClick={() => setDense(true)} className={cn('p-1', !dense && 'opacity-40')}>
              <Grid3x3 className="size-4" />
            </button>
            <button type="button" aria-pressed={!dense} aria-label="Две колонки" onClick={() => setDense(false)} className={cn('p-1', dense && 'opacity-40')}>
              <Grid2x2 className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-4">
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={c.clear} className="label-xs inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 hover:bg-muted" aria-label={`Убрать фильтр: ${c.label}`}>
              {c.label} <X className="size-3" />
            </button>
          ))}
          <button type="button" onClick={() => setFilters({ ...NO_FILTERS, inStock: filters.inStock })} className="label-xs px-2 text-muted-foreground underline-offset-4 hover:underline">
            Сбросить всё
          </button>
        </div>
      )}

      <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <div className="border-b border-border px-6 py-5">
            <SheetTitle className="title-xl text-2xl">Фильтры</SheetTitle>
            <SheetDescription className="sr-only">Пол, размер, цвет, цена и наличие</SheetDescription>
          </div>
          <div className="flex-1 overflow-y-auto px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <fieldset className="border-b border-border py-6">
              <legend className="label-xs float-left mb-3 w-full font-bold">Пол</legend>
              <div className="clear-both flex flex-wrap gap-2">
                {GENDERS.map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={filters.gender === key} onClick={() => set({ gender: key })} className={chip(filters.gender === key)}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            {sizes.length > 0 && (
              <fieldset className="border-b border-border py-6">
                <legend className="label-xs float-left mb-3 w-full font-bold">Размер</legend>
                <div className="clear-both flex flex-wrap gap-2">
                  {sizes.map((s) => (
                    <button key={s} type="button" aria-pressed={filters.sizes.includes(s)} onClick={() => set({ sizes: toggle(filters.sizes, s) })} className={cn(chip(filters.sizes.includes(s)), 'min-w-12')}>
                      {s}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {colors.length > 0 && (
              <fieldset className="border-b border-border py-6">
                <legend className="label-xs float-left mb-3 w-full font-bold">Цвет</legend>
                <div className="clear-both flex flex-wrap gap-2">
                  {colors.map((c) => (
                    <button key={c.name} type="button" aria-pressed={filters.colors.includes(c.name)} onClick={() => set({ colors: toggle(filters.colors, c.name) })} className={cn(chip(filters.colors.includes(c.name)), 'inline-flex items-center gap-2')}>
                      <span className="size-3.5 rounded-full border border-black/10" style={{ background: c.hex }} />
                      {c.name}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset className="border-b border-border py-6">
              <legend className="label-xs float-left mb-3 w-full font-bold">Цена</legend>
              <div className="clear-both flex items-center gap-3">
                <Input inputMode="numeric" aria-label="Цена от" placeholder={`от ${minPrice}`} value={filters.priceFrom} onChange={(e) => set({ priceFrom: e.target.value.replace(/\D/g, '') })} className="h-11 rounded-xl" />
                <span className="text-muted-foreground">—</span>
                <Input inputMode="numeric" aria-label="Цена до" placeholder={`до ${maxPrice}`} value={filters.priceTo} onChange={(e) => set({ priceTo: e.target.value.replace(/\D/g, '') })} className="h-11 rounded-xl" />
              </div>
            </fieldset>
            <label className="flex items-center justify-between py-6">
              <span className="label-xs font-bold">Только в наличии</span>
              <Switch checked={filters.inStock} onCheckedChange={(inStock) => set({ inStock })} />
            </label>
          </div>
          <div className="flex gap-3 border-t border-border px-6 py-4">
            <Button variant="outline" className="h-12 flex-1 rounded-xl" onClick={() => setFilters(NO_FILTERS)}>
              Сбросить
            </Button>
            <Button className="h-12 flex-[2] rounded-xl" onClick={() => setPanelOpen(false)}>
              {visible.length ? `Показать ${visible.length}` : 'Ничего не найдено'}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <p className="text-sm text-muted-foreground">Нет товаров под выбранные фильтры.</p>
          <Button variant="outline" className="rounded-xl" onClick={() => setFilters(NO_FILTERS)}>
            Сбросить фильтры
          </Button>
        </div>
      ) : (
        <div className={cn('mt-8 grid grid-cols-2 gap-x-4 gap-y-10', dense ? 'md:grid-cols-3 lg:grid-cols-4' : 'sm:grid-cols-2 lg:mx-auto lg:max-w-5xl')}>
          {visible.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
