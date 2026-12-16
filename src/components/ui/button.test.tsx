import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

describe("Button loading state", () => {
  it("disables a button and announces its busy state while loading", () => {
    render(<Button loading>Guardar</Button>);

    const button = screen.getByRole("button", { name: "Guardar" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.querySelector("svg")).not.toBeNull();
  });

  it("marks a slotted link unavailable while loading", () => {
    render(
      <Button asChild loading>
        <a href="/login">Entrar</a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "Entrar" });
    expect(link.getAttribute("aria-disabled")).toBe("true");
    expect(link.className).toContain("pointer-events-none");
  });
});
