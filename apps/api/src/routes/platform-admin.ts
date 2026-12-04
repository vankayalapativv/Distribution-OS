import { Hono } from "hono";
import { success } from "../lib/api-response";
import { requireNeonIdentity } from "../lib/authz";
import { getOwnerSqlClient } from "../lib/db";
import {
  readJsonObject,
  requiredNumber,
  requiredString,
  optionalNumber,
  optionalBoolean,
  optionalString,
} from "../lib/request-body";
import {
  approveEnterprise,
  archiveEnterprise,
  getEnterpriseDetail,
  listEnterprises,
  listEnterpriseCharges,
  listEnterpriseUsers,
  purgeEnterprise,
  rejectEnterprise,
  resolvePlatformOwner,
  restoreEnterprise,
  type PurgeEffects,
  setEnterpriseEnforcement,
  setEnterpriseStatus,
  updateEnterpriseDuesBands,
  updateEnterpriseFreePeriod,
  updateEnterpriseInvoiceSeries,
  updateEnterprisePricing,
  updateEnterpriseProfile,
  updateEnterpriseSettings,
  upsertEnterpriseGodowns,
  type DuesBandInput,
  type GodownInput,
} from "../services/platform-admin";
import { exportEnterprise } from "../services/platform-export";
import { getOwnerInvoiceKey, saveSubscriptionInvoice } from "../services/subscription-invoices";
import { R2_STORAGE_CLASS } from "../lib/r2";
import { ApiError } from "../lib/errors";
import type { ApiEnv } from "../types";

const MAX_INVOICE_BYTES = 10 * 1024 * 1024;

/**
 * Platform-owner cockpit API (the `admin.` surface). Every handler verifies the
 * caller is a platform owner and runs on the owner client (cross-enterprise).
 * Mounted outside the billing gate.
 */
export const platformAdminRoutes = new Hono<ApiEnv>()
  .get("/enterprises", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    await resolvePlatformOwner(sql, externalUserId);
    const status = c.req.query("status");
    return c.json(success(c, { enterprises: await listEnterprises(sql, { status }) }));
  })
  .get("/enterprises/:id", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    await resolvePlatformOwner(sql, externalUserId);
    return c.json(success(c, await getEnterpriseDetail(sql, c.req.param("id"))));
  })
  .post("/enterprises/:id/approve", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const result = await approveEnterprise(sql, ownerId, c.req.param("id"), {
      model: requiredString(body, "model") as "per_seat" | "flat",
      amountPaisa: requiredNumber(body, "amountPaisa"),
      gstRateBp: optionalNumber(body, "gstRateBp") ?? undefined,
      freeMonths: optionalNumber(body, "freeMonths") ?? undefined,
      freeForever: optionalBoolean(body, "freeForever") ?? undefined,
    });
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/pricing", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const result = await updateEnterprisePricing(sql, ownerId, c.req.param("id"), {
      model: requiredString(body, "model") as "per_seat" | "flat",
      amountPaisa: requiredNumber(body, "amountPaisa"),
      gstRateBp: optionalNumber(body, "gstRateBp") ?? undefined,
      freeMonths: optionalNumber(body, "freeMonths") ?? undefined,
      freeForever: optionalBoolean(body, "freeForever") ?? undefined,
    });
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/free-period", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const result = await updateEnterpriseFreePeriod(sql, ownerId, c.req.param("id"), {
      freeMonths: optionalNumber(body, "freeMonths") ?? undefined,
      freeForever: optionalBoolean(body, "freeForever") ?? undefined,
    });
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/status", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    // `op` (not `action`): the web BFF consumes `action` to route to this endpoint.
    const op = requiredString(body, "op");
    if (op !== "suspend" && op !== "reactivate")
      throw new ApiError("VALIDATION", "op must be suspend or reactivate.", 422);
    const result = await setEnterpriseStatus(sql, ownerId, c.req.param("id"), op);
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/profile", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const result = await updateEnterpriseProfile(sql, ownerId, c.req.param("id"), {
      name: optionalString(body, "name") ?? undefined,
      legalName: optionalString(body, "legalName") ?? undefined,
      gstin: optionalString(body, "gstin") ?? undefined,
      contactName: optionalString(body, "contactName") ?? undefined,
      contactPhone: optionalString(body, "contactPhone") ?? undefined,
      contactEmail: optionalString(body, "contactEmail") ?? undefined,
      addressLine1: optionalString(body, "addressLine1") ?? undefined,
      addressLine2: optionalString(body, "addressLine2") ?? undefined,
      addressCity: optionalString(body, "addressCity") ?? undefined,
      addressState: optionalString(body, "addressState") ?? undefined,
      addressPincode: optionalString(body, "addressPincode") ?? undefined,
    });
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/settings", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const settings = (body.settings ?? {}) as Record<string, unknown>;
    const result = await updateEnterpriseSettings(sql, ownerId, c.req.param("id"), settings);
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/invoice-series", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const result = await updateEnterpriseInvoiceSeries(sql, ownerId, c.req.param("id"), {
      prefix: optionalString(body, "prefix") ?? undefined,
      finYear: optionalString(body, "finYear") ?? undefined,
    });
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/godowns", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const godowns = Array.isArray(body.godowns) ? (body.godowns as GodownInput[]) : [];
    const result = await upsertEnterpriseGodowns(sql, ownerId, c.req.param("id"), godowns);
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/dues-bands", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const bands = Array.isArray(body.bands) ? (body.bands as DuesBandInput[]) : [];
    const result = await updateEnterpriseDuesBands(sql, ownerId, c.req.param("id"), bands);
    return c.json(success(c, result));
  })
  .get("/enterprises/:id/charges", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    await resolvePlatformOwner(sql, externalUserId);
    return c.json(success(c, { charges: await listEnterpriseCharges(sql, c.req.param("id")) }));
  })
  .get("/enterprises/:id/users", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    await resolvePlatformOwner(sql, externalUserId);
    return c.json(success(c, { users: await listEnterpriseUsers(sql, c.req.param("id")) }));
  })
  .get("/enterprises/:id/export", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    await resolvePlatformOwner(sql, externalUserId);
    const { bytes, fileName } = await exportEnterprise(sql, c.req.param("id"), c.env.PHOTOS);
    const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return new Response(body, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  })
  .post("/enterprises/:id/archive", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const result = await archiveEnterprise(sql, ownerId, c.req.param("id"));
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/restore", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const result = await restoreEnterprise(sql, ownerId, c.req.param("id"));
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/purge", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const confirmName = requiredString(body, "confirmName");
    const bucket = c.env.PHOTOS;
    const effects: PurgeEffects = {
      // Real R2 cleanup (binding present). Chunked — R2 delete takes ≤1000 keys.
      deleteR2Keys: async (keys) => {
        if (!bucket) return;
        for (let i = 0; i < keys.length; i += 1000) await bucket.delete(keys.slice(i, i + 1000));
      },
      // Neon Auth login removal is the web BFF's job (it holds the admin session);
      // the service returns `purgedLoginIds` for it to finish. No-op here.
      deleteAuthUsers: async () => {},
    };
    const result = await purgeEnterprise(sql, ownerId, c.req.param("id"), confirmName, effects);
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/charges/:chargeId/subscription-invoice", async (c) => {
    // Owner uploads the monthly GST tax-invoice PDF for one billing charge. The
    // R2 key is deterministic per charge, so a re-upload overwrites (replace);
    // amounts are derived from the charge in saveSubscriptionInvoice.
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    await resolvePlatformOwner(sql, externalUserId);
    const bucket = c.env.PHOTOS;
    if (!bucket) throw new ApiError("STORAGE_UNAVAILABLE", "File storage is not configured.", 503);
    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0)
      throw new ApiError("VALIDATION", "Attach the invoice PDF as the 'file' form field.", 422);
    if (file.type !== "application/pdf")
      throw new ApiError("VALIDATION", "The subscription invoice must be a PDF.", 422);
    if (file.size > MAX_INVOICE_BYTES)
      throw new ApiError("VALIDATION", "The invoice PDF must be under 10 MB.", 422);
    const enterpriseId = c.req.param("id");
    const chargeId = c.req.param("chargeId");
    const r2Key = `subscription-invoices/${enterpriseId}/${chargeId}.pdf`;
    await bucket.put(r2Key, await file.arrayBuffer(), {
      httpMetadata: { contentType: "application/pdf" },
      storageClass: R2_STORAGE_CLASS,
    });
    const result = await saveSubscriptionInvoice(sql, { enterpriseId, chargeId, r2Key });
    return c.json(success(c, result), 201);
  })
  .get("/enterprises/:id/charges/:chargeId/subscription-invoice", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    await resolvePlatformOwner(sql, externalUserId);
    const bucket = c.env.PHOTOS;
    const key = bucket ? await getOwnerInvoiceKey(sql, c.req.param("id"), c.req.param("chargeId")) : null;
    const object = key && bucket ? await bucket.get(key) : null;
    if (!object) throw new ApiError("NOT_FOUND", "Invoice not found.", 404);
    return new Response(object.body as unknown as ReadableStream, {
      headers: { "Content-Type": "application/pdf", "Cache-Control": "private, max-age=300" },
    });
  })
  .post("/enterprises/:id/enforcement", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const result = await setEnterpriseEnforcement(sql, ownerId, c.req.param("id"), body.enforced === true);
    return c.json(success(c, result));
  })
  .post("/enterprises/:id/reject", async (c) => {
    const { externalUserId } = requireNeonIdentity(c);
    const sql = getOwnerSqlClient(c);
    const ownerId = await resolvePlatformOwner(sql, externalUserId);
    const body = await readJsonObject(c);
    const result = await rejectEnterprise(sql, ownerId, c.req.param("id"), requiredString(body, "reason"));
    return c.json(success(c, result));
  });
