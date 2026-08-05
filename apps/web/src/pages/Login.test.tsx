import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLogin } from "../hooks/useAuth";
import Login from "./Login";

const mockNavigate = vi.fn();

vi.mock("../hooks/useAuth", () => ({
  useLogin: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function renderLogin() {
  return render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  );
}

describe("Login", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    mockNavigate.mockReset();
    vi.mocked(useLogin).mockReturnValue({
      mutate,
      isPending: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useLogin>);
  });

  it("renders the login form", () => {
    renderLogin();

    expect(screen.getByRole("heading", { name: "Log in to TeamPulse" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Register" })).toBeInTheDocument();
  });

  it("shows an inline validation error for an empty password and does not call the mutation", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByText("String must contain at least 1 character(s)")).toBeInTheDocument();
  });

  it("calls the login mutation with the right payload and navigates on success", async () => {
    mutate.mockImplementation((_input, options) => {
      options?.onSuccess?.();
    });
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "password1");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(mutate).toHaveBeenCalledWith(
      { email: "ada@example.com", password: "password1" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/", { replace: true });
  });

  it("renders a server error banner on mutation failure", () => {
    vi.mocked(useLogin).mockReturnValue({
      mutate,
      isPending: false,
      isError: true,
      error: new Error("Invalid email or password"),
    } as unknown as ReturnType<typeof useLogin>);

    renderLogin();

    expect(screen.getByText("Invalid email or password")).toBeInTheDocument();
  });
});
