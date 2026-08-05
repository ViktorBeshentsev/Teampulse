import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRegister } from "../hooks/useAuth";
import Register from "./Register";

const mockNavigate = vi.fn();

vi.mock("../hooks/useAuth", () => ({
  useRegister: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function renderRegister() {
  return render(
    <MemoryRouter>
      <Register />
    </MemoryRouter>,
  );
}

interface FillFormOptions {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

async function fillForm(
  user: ReturnType<typeof userEvent.setup>,
  { name = "Ada Lovelace", email = "ada@example.com", password = "password1", confirmPassword = password }: FillFormOptions = {},
) {
  await user.type(screen.getByLabelText("Name"), name);
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.type(screen.getByLabelText("Confirm password"), confirmPassword);
}

describe("Register", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    mockNavigate.mockReset();
    vi.mocked(useRegister).mockReturnValue({
      mutate,
      isPending: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useRegister>);
  });

  it("renders the registration form", () => {
    renderRegister();

    expect(screen.getByRole("heading", { name: "Create your TeamPulse account" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toBeInTheDocument();
  });

  it("shows an inline validation error for a too-short password and does not call the mutation", async () => {
    const user = userEvent.setup();
    renderRegister();

    await fillForm(user, { password: "short", confirmPassword: "short" });
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByText("String must contain at least 8 character(s)")).toBeInTheDocument();
  });

  it("blocks submission with an inline error when password and confirmation mismatch", async () => {
    const user = userEvent.setup();
    renderRegister();

    await fillForm(user, { password: "password1", confirmPassword: "password2" });
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByText("Passwords do not match")).toBeInTheDocument();
  });

  it("calls the register mutation with the right payload and navigates on success", async () => {
    mutate.mockImplementation((_input, options) => {
      options?.onSuccess?.();
    });
    const user = userEvent.setup();
    renderRegister();

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(mutate).toHaveBeenCalledWith(
      { name: "Ada Lovelace", email: "ada@example.com", password: "password1" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/", { replace: true });
  });

  it("renders a server error banner on mutation failure", () => {
    vi.mocked(useRegister).mockReturnValue({
      mutate,
      isPending: false,
      isError: true,
      error: new Error("Email already registered"),
    } as unknown as ReturnType<typeof useRegister>);

    renderRegister();

    expect(screen.getByText("Email already registered")).toBeInTheDocument();
  });
});
