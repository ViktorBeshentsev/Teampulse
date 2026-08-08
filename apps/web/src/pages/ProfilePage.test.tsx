import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProfilePage from "./ProfilePage";
import * as usersApi from "../api/users";
import * as uploadsApi from "../api/uploads";
import { useCurrentUser, useUpdateProfile } from "../hooks/useAuth";

vi.mock("../api/users");
vi.mock("../api/uploads");
vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
  useUpdateProfile: vi.fn(),
}));

const ADA = {
  id: "1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  createdAt: "2026-01-15T00:00:00.000Z",
  role: "regular" as const,
};

function renderPage(initialPath = "/profile/AdaLovelace") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/profile/:name" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ProfilePage", () => {
  const updateProfileMutate = vi.fn();

  beforeEach(() => {
    updateProfileMutate.mockReset();
    vi.mocked(usersApi.listUsers).mockReset();
    vi.mocked(uploadsApi.uploadImage).mockReset();
    vi.mocked(useUpdateProfile).mockReturnValue({
      mutate: updateProfileMutate,
    } as unknown as ReturnType<typeof useUpdateProfile>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: ADA,
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders the resolved user's name, email, id, and formatted registration date", async () => {
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA]);

    renderPage();

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument();
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
    expect(screen.getByText(/Member since/)).toHaveTextContent("Jan");
    expect(screen.getByText("ID: 1")).toBeInTheDocument();
  });

  it("shows a not-found message when no user matches the URL", async () => {
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA]);

    renderPage("/profile/NoSuchUser");

    expect(await screen.findByText("Profile not found.")).toBeInTheDocument();
  });

  it("shows the avatar-change control on your own profile", async () => {
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA]);

    renderPage();

    expect(await screen.findByLabelText("Change photo")).toBeInTheDocument();
  });

  it("hides the avatar-change control on someone else's profile", async () => {
    const BOB = {
      id: "2",
      name: "Bob",
      email: "bob@example.com",
      createdAt: "2026-01-01T00:00:00.000Z",
      role: "regular" as const,
    };
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA, BOB]);

    renderPage("/profile/Bob");

    await screen.findByRole("heading", { name: "Bob" });
    expect(screen.queryByLabelText("Change photo")).not.toBeInTheDocument();
  });

  it("hides the remove-photo button when there is no avatar set", async () => {
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA]);

    renderPage();

    await screen.findByRole("heading", { name: "Ada Lovelace" });
    expect(screen.queryByRole("button", { name: "Remove photo" })).not.toBeInTheDocument();
  });

  it("shows the remove-photo button on your own profile once an avatar is set", async () => {
    const ADA_WITH_AVATAR = { ...ADA, avatarUrl: "/uploads/abc.png" };
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA_WITH_AVATAR]);

    renderPage();

    expect(await screen.findByRole("button", { name: "Remove photo" })).toBeInTheDocument();
  });

  it("hides the remove-photo button on someone else's profile even if they have an avatar", async () => {
    const BOB = {
      id: "2",
      name: "Bob",
      email: "bob@example.com",
      createdAt: "2026-01-01T00:00:00.000Z",
      avatarUrl: "/uploads/bob.png",
      role: "regular" as const,
    };
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA, BOB]);

    renderPage("/profile/Bob");

    await screen.findByRole("heading", { name: "Bob" });
    expect(screen.queryByRole("button", { name: "Remove photo" })).not.toBeInTheDocument();
  });

  it("clicking remove photo clears the profile's avatarUrl", async () => {
    const ADA_WITH_AVATAR = { ...ADA, avatarUrl: "/uploads/abc.png" };
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA_WITH_AVATAR]);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Remove photo" }));

    expect(updateProfileMutate).toHaveBeenCalledWith(
      { avatarUrl: null },
      expect.objectContaining({ onError: expect.any(Function) }),
    );
  });

  it("shows an error message when removing the avatar fails", async () => {
    const ADA_WITH_AVATAR = { ...ADA, avatarUrl: "/uploads/abc.png" };
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA_WITH_AVATAR]);
    updateProfileMutate.mockImplementation((_input, options) => {
      options?.onError?.();
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Remove photo" }));

    expect(await screen.findByText("Failed to remove avatar.")).toBeInTheDocument();
  });

  it("uploads a picked file and updates the profile's avatarUrl", async () => {
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA]);
    vi.mocked(uploadsApi.uploadImage).mockResolvedValue({ url: "/uploads/abc.png" });
    const user = userEvent.setup();
    renderPage();
    const input = await screen.findByLabelText("Change photo");
    const file = new File(["fake"], "avatar.png", { type: "image/png" });

    await user.upload(input, file);

    await waitFor(() => expect(uploadsApi.uploadImage).toHaveBeenCalledWith(file));
    expect(updateProfileMutate).toHaveBeenCalledWith(
      { avatarUrl: "/uploads/abc.png" },
      expect.objectContaining({ onError: expect.any(Function), onSettled: expect.any(Function) }),
    );
  });

  it("shows an error message when the upload fails", async () => {
    vi.mocked(usersApi.listUsers).mockResolvedValue([ADA]);
    vi.mocked(uploadsApi.uploadImage).mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();
    renderPage();
    const input = await screen.findByLabelText("Change photo");
    const file = new File(["fake"], "avatar.png", { type: "image/png" });

    await user.upload(input, file);

    expect(await screen.findByText("Failed to upload image.")).toBeInTheDocument();
    expect(updateProfileMutate).not.toHaveBeenCalled();
  });
});
