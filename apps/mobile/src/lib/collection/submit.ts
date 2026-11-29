/**
 * Online-only submit for the record-collection screen. Creates the collection
 * AND uploads the receipt in ONE multipart request (no second round-trip for the
 * proof). A STABLE clientUuid (from the screen) makes the create idempotent, so a
 * retry reuses the existing collection instead of creating a duplicate. (The
 * offline outbox replay still posts JSON + proof separately — both idempotent.)
 */
import { File } from "expo-file-system";
import { API_BASE_URL } from "../api";
import { istDate } from "../day-flag";
import { appendGeo, postMultipartJson } from "../photo-upload-post";
import type { PickedPhoto } from "../photos";

export interface SubmitParams {
  token: string | null;
  customerId: string;
  collectionType: "general" | "advance";
  amountNum: number;
  mode: string;
  reference: string;
  bankName: string;
  photo: PickedPhoto;
  clientUuid: string;
  onStatus: (status: string) => void;
}

/** Returns the server collection code on success; throws on failure (the whole
 *  create+proof is one request now, so there's no half-saved collection). */
export async function submitCollection(p: SubmitParams): Promise<string> {
  p.onStatus("Saving…");
  const form = new FormData();
  form.append("customerId", p.customerId);
  // IST business day, not UTC — a post-midnight collection must land on today.
  form.append("collectionDate", istDate());
  form.append("paymentMode", p.mode);
  form.append("collectionType", p.collectionType);
  form.append("collectionAmount", String(p.amountNum));
  if (p.reference.trim()) form.append("paymentReferenceNumber", p.reference.trim());
  if (p.mode === "cheque" && p.bankName.trim()) form.append("bankName", p.bankName.trim());
  form.append("clientUuid", p.clientUuid);
  const name = p.photo.uri.split("/").pop() || "proof.jpg";
  form.append("photo", new File(p.photo.uri) as unknown as Blob, name);
  appendGeo(form, {
    latitude: p.photo.latitude ?? undefined,
    longitude: p.photo.longitude ?? undefined,
    address: p.photo.address ?? undefined,
  });

  const res = await postMultipartJson<{ id: string; collectionCode: string }>(
    `${API_BASE_URL}/collections`,
    p.token ? { Authorization: `Bearer ${p.token}` } : undefined,
    form,
  );
  return res.collectionCode;
}
