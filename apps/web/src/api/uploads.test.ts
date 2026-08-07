import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadImage } from "./uploads";

function mockFetchOnce(response: Partial<Response>) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => undefined,
    ...response,
  } as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("uploadImage", () => {
  it("posts the file as multipart form data and returns the parsed url", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ url: "/uploads/abc.png" }) });
    const file = new File(["fake-bytes"], "photo.png", { type: "image/png" });

    const result = await uploadImage(file);

    expect(fetchMock).toHaveBeenCalledWith("/uploads", {
      method: "POST",
      body: expect.any(FormData),
    });
    const [, options] = fetchMock.mock.calls[0];
    expect((options.body as FormData).get("file")).toBe(file);
    expect(result).toEqual({ url: "/uploads/abc.png" });
  });

  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 400 });
    const file = new File(["fake-bytes"], "photo.png", { type: "image/png" });

    await expect(uploadImage(file)).rejects.toThrow("Request failed with status 400");
  });
});
