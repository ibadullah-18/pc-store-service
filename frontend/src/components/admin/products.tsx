"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { categoryOptions, type AdminProductPage } from "@/lib/admin-catalog";
import { adminFetch } from "@/lib/admin";
import type { ProductCategory } from "@/lib/api/types";
import { describeError } from "@/lib/api/client";
import { formatPrice } from "@/lib/format";
import { PlusIcon, SearchIcon } from "../icons";
import { ListSkeleton, LoadError, SectionHead, StatusPill } from "../account/area/shared";

const PAGE_SIZE = 50;
type Load = { kind: "loading" } | { kind: "ready"; data: AdminProductPage } | { kind: "error"; message: string };

/** Every product, published or not, with search and category filter. */
export function AdminProductList() {
  const [category, setCategory] = useState<ProductCategory | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [state, setState] = useState<Load>({ kind: "loading" });

  // Searching waits for a pause in typing so each keystroke does not hit the API.
  useEffect(() => {
    const timer = setTimeout(() => { setSearch(query.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (category) params.set("category", category);
    if (search) params.set("q", search.slice(0, 100));
    try {
      setState({ kind: "ready", data: await adminFetch<AdminProductPage>(`/api/admin/catalog/products?${params}`) });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, [category, search, page]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="acct-sections">
      <SectionHead
        title="Məhsullar"
        level={1}
        lede="Dərc olunmamışlar da daxil olmaqla bütün məhsullar."
        action={<Link href="/admin/mehsullar/yeni" className="button button--navy"><PlusIcon /> Yeni məhsul</Link>}
      />

      <div className="admin-toolbar">
        <label className="admin-search">
          <SearchIcon />
          <span className="visually-hidden">Ad, SKU və ya marka ilə axtar</span>
          <input type="search" value={query} maxLength={100} placeholder="Ad, SKU və ya marka" onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="admin-filters" role="group" aria-label="Kateqoriya">
          <button type="button" aria-pressed={category === null} onClick={() => { setCategory(null); setPage(1); }}>Hamısı</button>
          {categoryOptions.map((option) => (
            <button key={option.value} type="button" aria-pressed={category === option.value}
              onClick={() => { setCategory(option.value); setPage(1); }}>
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {state.kind === "loading" && <ListSkeleton rows={6} height={52} />}
      {state.kind === "error" && <LoadError message={state.message} onRetry={load} />}
      {state.kind === "ready" && (state.data.items.length === 0 ? (
        <div className="acct-card acct-empty">
          <p>{search ? `“${search}” üzrə məhsul tapılmadı.` : "Bu kateqoriyada hələ məhsul yoxdur."}</p>
        </div>
      ) : (
        <div className="acct-card admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Məhsul</th><th scope="col">Kateqoriya</th><th scope="col">Marka</th>
                <th scope="col" className="num">Qiymət</th><th scope="col" className="num">Stok</th><th scope="col">Vəziyyət</th>
              </tr>
            </thead>
            <tbody>
              {state.data.items.map((product) => (
                <tr key={product.id}>
                  <th scope="row" className="admin-table__wrap">
                    <Link href={`/admin/mehsullar/${product.id}`} className="admin-table__link">{product.name}</Link>
                    <span className="admin-table__sub">{product.sku}</span>
                  </th>
                  <td>{categoryOptions.find((option) => option.value === product.category)?.label ?? product.category}</td>
                  <td>{product.brand ?? <span className="admin-muted">Yoxdur</span>}</td>
                  <td className="num price">{formatPrice(product.priceMinor)}</td>
                  <td className={`num${product.stock === 0 ? " admin-stock--out" : ""}`}>{product.stock === 0 ? "Bitib" : product.stock}</td>
                  <td>
                    <StatusPill tone={product.published ? "done" : "stop"}>{product.published ? "Dərc olunub" : "Qaralama"}</StatusPill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {state.kind === "ready" && (page > 1 || state.data.hasMore) && (
        <div className="admin-pager">
          <button type="button" className="button button--ghost acct-cancel" disabled={page === 1} onClick={() => setPage(page - 1)}>Əvvəlki</button>
          <span>Səhifə {page}</span>
          <button type="button" className="button button--ghost acct-cancel" disabled={!state.data.hasMore} onClick={() => setPage(page + 1)}>Növbəti</button>
        </div>
      )}
    </div>
  );
}
