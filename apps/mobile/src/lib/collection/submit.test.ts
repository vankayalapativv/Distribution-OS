import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { submitCollection, type SubmitParams } from "./submit";
import type { PickedPhoto } from "../photos";

const postMultipartJson = vi.fn<(...a: unknown[]) => Promise<unknown>>(() =>
  Promise.resolve({ id: "col1", collectionCode: "COL-1" }),
);
const appendGeo = vi.fn();
// Mock the native-heavy imports so this runs in the node "logic" project.
vi.mock("expo-file-system", () => ({ File: class extends Blob { constructor(public uri: string) { super([]); } } }));
vi.mock("../api", () => ({ API_BASE_URL: "http://api/v1" }));
vi.mock("../day-flag", () => ({ istDate: () => "2026-11-27" }));
vi.mock("../photo-upload-post", () => ({
  postMultipartJson: (...a: unknown[]) => postMultipartJson(...a),
  appendGeo: (...a: unknown[]) => appendGeo(...a),
}));

const photo = { uri: "file://p.jpg", name: "p.jpg", type: "image/jpeg", latitude: 17.4, longitude: 78.5, address: "MG Rd" } as PickedPhoto;
const onStatus = vi.fn();
function params(over: Partial<SubmitParams> = {}): SubmitParams {
  return {
    token: "tok", customerId: "c1", collectionType: "general", amountNum: 500,
    mode: "cash", reference: " ref-9 ", bankName: " HDFC ", photo, clientUuid: "uuid-1", onStatus, ...over,
  };
}
/** The FormData passed to the last postMultipartJson call. */
const sentForm = () => postMultipartJson.mock.calls.at(-1)![2] as FormData;

beforeEach(() => { postMultipartJson.mockResolvedValue({ id: "col1", collectionCode: "COL-1" }); });
afterEach(() => vi.clearAllMocks());

describe("submitCollection", () => {
  it("posts ONE multipart request to /collections with the fields + photo + geo", async () => {
    expect(await submitCollection(params())).toBe("COL-1");
    expect(postMultipartJson).toHaveBeenCalledTimes(1);
    const [url, headers] = postMultipartJson.mock.calls[0] as [string, Record<string, string>];
    expect(url).toBe("http://api/v1/collections");
    expect(headers).toEqual({ Authorization: "Bearer tok" });
    const form = sentForm();
    expect(form.get("customerId")).toBe("c1");
    expect(form.get("collectionDate")).toBe("2026-11-27"); // IST
    expect(form.get("paymentMode")).toBe("cash");
    expect(form.get("collectionAmount")).toBe("500");
    expect(form.get("paymentReferenceNumber")).toBe("ref-9"); // trimmed
    expect(form.get("clientUuid")).toBe("uuid-1");
    expect(form.get("bankName")).toBeNull(); // not cheque
    expect(form.get("photo")).toBeInstanceOf(Blob);
    expect(appendGeo).toHaveBeenCalledWith(form, expect.objectContaining({ latitude: 17.4, address: "MG Rd" }));
    expect(onStatus).toHaveBeenCalledWith("Saving…");
  });

  it("keeps the bank name only for cheque payments", async () => {
    await submitCollection(params({ mode: "cheque" }));
    expect(sentForm().get("bankName")).toBe("HDFC");
  });

  it("omits a blank cheque bank name", async () => {
    await submitCollection(params({ mode: "cheque", bankName: "   " }));
    expect(sentForm().get("bankName")).toBeNull();
  });

  it("omits a blank reference", async () => {
    await submitCollection(params({ reference: "   " }));
    expect(sentForm().get("paymentReferenceNumber")).toBeNull();
  });

  it("propagates a failure (no half-saved collection — it's one request)", async () => {
    postMultipartJson.mockRejectedValue(new Error("422 bad amount"));
    await expect(submitCollection(params())).rejects.toThrow("422 bad amount");
  });
});
