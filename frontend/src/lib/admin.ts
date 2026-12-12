"use client";

import { ApiRequestError, apiFetch } from "./api/client";

/** Module permissions as the backend names them (StaffPermissions.Available). */
export type Permission = "orders" | "cash-payments" | "marketing" | "catalog" | "repairs" | "site-content" | "dashboard";

/** GET /api/admin/me: administrators hold every permission; staff hold what was granted. */
export type AdminAccess = { administrator: boolean; permissions: Permission[] };

/** Fired when an admin call is refused, so the shell re-reads access and drops stale pages. */
export const ADMIN_ACCESS_EVENT = "admin:access-changed";

/**
 * apiFetch for admin modules. A 403 means the permission was taken away while
 * the page was open: the shell is told to re-check access before the caller
 * shows its own message.
 */
export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await apiFetch<T>(path, init);
  } catch (error) {
    if (error instanceof ApiRequestError && error.detail.status === 403) {
      window.dispatchEvent(new Event(ADMIN_ACCESS_EVENT));
    }
    throw error;
  }
}

export type AdminOrderSummary = {
  id: string;
  status: "pending" | "confirmed" | "shipped" | "delivered" | "cancelled" | "expired";
  totalMinor: number;
  createdUtc: string;
  updatedUtc: string;
  paymentStatus: "pending" | "received" | "not-required";
};

export type AdminOrderDetail = AdminOrderSummary & {
  address: string;
  metro: string | null;
  note: string | null;
  subtotalMinor: number;
  discountMinor: number;
  promoCode: string | null;
  promotionTitle: string | null;
  cashReceivedUtc: string | null;
  reservationExpiresUtc: string | null;
  customerName: string | null;
  customerPhone: string | null;
  items: { productId: string; sku: string; name: string; unitPriceMinor: number; quantity: number }[];
  timeline: { status: AdminOrderSummary["status"]; changedUtc: string }[];
};

/** Staff actions the backend accepts from each order status (OrderTransitions). */
export const orderActions: Record<AdminOrderSummary["status"], { target: "confirmed" | "shipped" | "delivered" | "cancelled"; label: string }[]> = {
  pending: [{ target: "confirmed", label: "Təsdiqlə" }, { target: "cancelled", label: "Ləğv et" }],
  confirmed: [{ target: "shipped", label: "Göndərildi" }, { target: "cancelled", label: "Ləğv et" }],
  shipped: [{ target: "delivered", label: "Təhvil verildi" }],
  delivered: [],
  cancelled: [],
  expired: [],
};

export type AdminRepairSummary = {
  id: string;
  status: "submitted" | "in-review" | "in-progress" | "resolved" | "cancelled";
  createdUtc: string;
  updatedUtc: string;
};

/** Staff actions the backend accepts from each repair status. */
export const repairActions: Record<AdminRepairSummary["status"], { target: AdminRepairSummary["status"]; label: string }[]> = {
  submitted: [{ target: "in-review", label: "Baxışa götür" }, { target: "cancelled", label: "Ləğv et" }],
  "in-review": [{ target: "in-progress", label: "Təmirə başla" }, { target: "cancelled", label: "Ləğv et" }],
  "in-progress": [{ target: "resolved", label: "Hazırdır" }, { target: "cancelled", label: "Ləğv et" }],
  resolved: [],
  cancelled: [],
};
