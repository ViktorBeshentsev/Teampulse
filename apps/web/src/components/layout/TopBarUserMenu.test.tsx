import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser, useLogout } from "../../hooks/useAuth";
import TopBarUserMenu from "./TopBarUserMenu";

const mockNavigate = vi.fn();

vi.mock("../../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
  useLogout: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function renderMenu() {
  return render(
    <MemoryRouter>
      <TopBarUserMenu />
    </MemoryRouter>,
  );
}

describe("TopBarUserMenu", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    mockNavigate.mockReset();
    vi.mocked(useLogout).mockReturnValue({
      mutate,
      isPending: false,
    } as unknown as ReturnType<typeof useLogout>);
  });

  it("renders nothing when there is no current user", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: null,
    } as ReturnType<typeof useCurrentUser>);

    const { container } = renderMenu();

    expect(container).toBeEmptyDOMElement();
  });

  it("renders the current user's name", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);

    renderMenu();

    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("AL")).toBeInTheDocument();
  });

  it("calls the logout mutation and navigates to /login on click", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);
    mutate.mockImplementation((_input, options) => {
      options?.onSuccess?.();
    });
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(mutate).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith("/login");
  });
});
