import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { uploadImage } from "../api/uploads";
import MarkdownEditor from "./MarkdownEditor";

vi.mock("../api/uploads", () => ({
  uploadImage: vi.fn(),
}));

describe("MarkdownEditor", () => {
  it("renders the initial markdown value", () => {
    render(<MarkdownEditor value="Hello world" onChange={() => {}} />);

    expect(screen.getByText("Hello world")).toBeInTheDocument();
  });

  // Lexical (the editor MDXEditor is built on) drives typing and pasting
  // through its own beforeinput/composition/clipboard command pipeline,
  // which jsdom doesn't fully implement (e.g. no global DragEvent) —
  // there's no realistic way to simulate a keystroke landing in the
  // document here, the same jsdom-can't-do-real-input gap KanbanBoard's
  // drag-and-drop tests document. The image-upload test below still
  // exercises onChange end to end (via the dialog's Save button, not a
  // raw keystroke), so onChange wiring isn't left untested.
  it("uploads a picked file through the image dialog and inserts its returned url", async () => {
    vi.mocked(uploadImage).mockResolvedValue({ url: "/uploads/generated.png" });
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<MarkdownEditor value="" onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "Insert image" }));
    const file = new File(["fake-bytes"], "photo.png", { type: "image/png" });
    // MDXEditor's upload <input> label isn't associated via `for`/`id`
    // (an upstream gap), so it can't be found via getByLabelText.
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, file);
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(uploadImage).toHaveBeenCalledWith(file));
    await waitFor(() =>
      expect(onChange.mock.calls.at(-1)?.[0]).toContain("/uploads/generated.png"),
    );
  });
});
