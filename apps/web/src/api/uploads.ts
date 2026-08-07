async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.json();
}

export function uploadImage(file: File): Promise<{ url: string }> {
  const formData = new FormData();
  formData.set("file", file);
  return fetch("/uploads", {
    method: "POST",
    body: formData,
  }).then((res) => parseResponse<{ url: string }>(res));
}
