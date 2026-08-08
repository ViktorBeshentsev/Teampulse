import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Avatar from "./Avatar";

describe("Avatar", () => {
  it("renders an image when avatarUrl is set", () => {
    render(<Avatar name="Ada Lovelace" avatarUrl="/uploads/abc.png" className="h-8 w-8" />);

    const img = screen.getByRole("img", { name: "Ada Lovelace" });
    expect(img).toHaveAttribute("src", "/uploads/abc.png");
  });

  it("renders initials when there is no avatarUrl", () => {
    render(<Avatar name="Ada Lovelace" className="h-8 w-8" />);

    expect(screen.getByText("AL")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
