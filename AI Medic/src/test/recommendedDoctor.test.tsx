import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import RecommendedDoctor from "@/components/shared/RecommendedDoctor";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "patient" } }) }));
describe("Doctor consultation navigation", () => {
  beforeEach(() => {
    localStorage.clear(); rpc.mockReset();
  });
  it("opens the top matching registered doctor's chat without sending medical data automatically", async () => {
    rpc.mockImplementation((name: string) => Promise.resolve({ error: null, data: name === "get_public_doctors" ? [
      { user_id: "doctor-low", full_name: "Low", specialty: "cardiology", avatar_url: null },
      { user_id: "doctor-top", full_name: "Top", specialty: "cardiology", avatar_url: null },
    ] : [{ doctor_id: "doctor-low", patient_count: 2 }, { doctor_id: "doctor-top", patient_count: 12 }] }));
    const navigation = vi.fn();
    window.addEventListener("app:navigate", navigation);
    render(<RecommendedDoctor specialty="Kardiolog" />);
    const button = await screen.findByRole("button", { name: /Top/ });
    fireEvent.click(button);
    expect(localStorage.getItem("open_chat_with")).toBe("doctor-top");
    expect(navigation.mock.calls[0][0].detail).toEqual({ tab: "chat" });
    expect(rpc).toHaveBeenCalledTimes(2);
    window.removeEventListener("app:navigate", navigation);
  });
  it("does not expose a consultation action when doctor lookup fails", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("offline") });
    render(<RecommendedDoctor specialty="Kardiolog" />);
    await waitFor(() => expect(screen.queryByRole("button", { name: /konsultatsiya/i })).toBeNull());
    expect(await screen.findByRole("button", { name: "Qayta urinish" })).toBeInTheDocument();
    expect(localStorage.getItem("open_chat_with")).toBeNull();
  });
});