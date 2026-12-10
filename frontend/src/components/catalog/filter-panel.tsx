import Link from "next/link";
import type { Brand, CatalogFilter } from "@/lib/api/types";
import { type CatalogParams, catalogHref, categories } from "@/lib/catalog";

type Props = { params: CatalogParams; brands: Brand[]; filters: CatalogFilter[] };

/**
 * Every option is a plain link to the next URL, so filtering works without
 * JavaScript and any result can be shared. Changing a filter resets paging.
 */
export function FilterPanel({ params, brands, filters }: Props) {
  const base = { ...params, page: 1 };

  return (
    <div className="filter-panel">
      <FilterGroup title="Kateqoriya">
        <Option href={catalogHref({ ...base, category: undefined })} selected={!params.category} kind="radio">Hamısı</Option>
        {categories.map((category) => (
          <Option key={category.id} href={catalogHref({ ...base, category: category.id })} selected={params.category === category.id} kind="radio">
            {category.label}
          </Option>
        ))}
      </FilterGroup>

      {brands.length > 0 && (
        <FilterGroup title="Marka">
          {brands.map((brand) => {
            const selected = params.brand === brand.slug;
            return (
              <Option key={brand.slug} href={catalogHref({ ...base, brand: selected ? undefined : brand.slug })} selected={selected} kind="radio">
                {brand.name}
              </Option>
            );
          })}
        </FilterGroup>
      )}

      {filters.map((filter) => (
        <FilterGroup key={filter.key} title={filter.name}>
          {filter.values.map((value) => {
            const token = `${filter.key}:${value}`;
            const selected = params.filters.some((item) => item.toLowerCase() === token.toLowerCase());
            const next = selected
              ? params.filters.filter((item) => item.toLowerCase() !== token.toLowerCase())
              : [...params.filters.filter((item) => !item.startsWith(`${filter.key}:`)), token];
            return (
              <Option key={value} href={catalogHref({ ...base, filters: next })} selected={selected} kind="radio">{value}</Option>
            );
          })}
        </FilterGroup>
      ))}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="filter-group">
      <h2 className="filter-group__title">{title}</h2>
      <ul className="filter-group__options">{children}</ul>
    </section>
  );
}

function Option({ href, selected, kind, children }: { href: string; selected: boolean; kind: "radio" | "check"; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} scroll={false} className={`filter-option filter-option--${kind}`} aria-current={selected ? "true" : undefined}>
        <span className="filter-option__box" aria-hidden="true" />
        <span>{children}</span>
        {selected && <span className="visually-hidden">(seçilib)</span>}
      </Link>
    </li>
  );
}

export type Chip = { key: string; label: string; removeHref: string };

export function activeFilterChips(params: CatalogParams, brands: Brand[], filters: CatalogFilter[]): Chip[] {
  const base = { ...params, page: 1 };
  const chips: Chip[] = [];
  const category = categories.find((item) => item.id === params.category);
  if (category) chips.push({ key: "category", label: category.label, removeHref: catalogHref({ ...base, category: undefined }) });
  if (params.q) chips.push({ key: "q", label: `“${params.q}”`, removeHref: catalogHref({ ...base, q: undefined }) });
  if (params.brand) {
    const name = brands.find((brand) => brand.slug === params.brand)?.name ?? params.brand;
    chips.push({ key: "brand", label: name, removeHref: catalogHref({ ...base, brand: undefined }) });
  }
  for (const token of params.filters) {
    const [key, value] = [token.slice(0, token.indexOf(":")), token.slice(token.indexOf(":") + 1)];
    const name = filters.find((filter) => filter.key === key)?.name ?? key;
    chips.push({
      key: `f-${token}`,
      label: `${name}: ${value}`,
      removeHref: catalogHref({ ...base, filters: params.filters.filter((item) => item !== token) }),
    });
  }
  return chips;
}
