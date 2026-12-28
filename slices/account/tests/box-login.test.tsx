// why: the login screen is React, which needs a DOM; @vitest-environment happy-dom
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { LearnerClient } from "@ibbun/learner/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoxDoor } from "../web/BoxDoor.tsx";
import { Still } from "../web/box/Still.tsx";
import { ClientContext } from "../web/client.ts";
import { fakeCanvas } from "./fake-canvas.ts";

configure({ asyncUtilTimeout: 10_000 });

const stage = vi.hoisted(() => ({ stir: vi.fn(), look: vi.fn(), leave: vi.fn(), close: vi.fn() }));
const openStage = vi.hoisted(() => vi.fn(async (..._: unknown[]) => stage));
vi.mock("../web/box/stage.ts", () => ({ openStage }));

const graphics = (card: string, named = true) => () => ({
  RENDERER: 1,
  getExtension: () => (named ? { UNMASKED_RENDERER_WEBGL: 2 } : null),
  getParameter: (which: number) => (which === (named ? 2 : 1) ? card : "hidden"),
});

const calm = (reduced: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query.includes("reduced-motion") }));

beforeEach(() => {
  calm(false);
  fakeCanvas(graphics("Iris Xe"));
});
afterEach(async () => {
  cleanup();
  vi.clearAllMocks();
  openStage.mockImplementation(async () => stage);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.palette;
});

const signIn = vi.fn(async (): Promise<unknown> => ({ ok: true, data: null }));
const open = () =>
  render(
    <ClientContext.Provider value={{ signIn } as unknown as LearnerClient}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<BoxDoor />} />
          <Route path="/signup" element={<BoxDoor />} />
          <Route path="/forgot-password" element={<BoxDoor />} />
          <Route path="/" element={<p>Today</p>} />
        </Routes>
      </MemoryRouter>
    </ClientContext.Provider>,
  );
const picture = () => document.querySelector(".box-login")?.getAttribute("data-picture");
const live = () => waitFor(() => expect(picture()).toBe("live"));
const send = () => fireEvent.submit(document.querySelector("form")!);

describe("the picture behind the login form", () => {
  it("is the closed box while the 3D part loads, then the live one", async () => {
    open();
    expect(picture()).toBe("loading");
    await live();
    const [canvas, host, form] = openStage.mock.calls[0]!;
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);
    expect(host).toBe(document.querySelector(".box-picture"));
    expect((form as Element).contains(screen.getByLabelText("Email"))).toBe(true);
  });

  it("reads the graphics card's plain name where the full one is not given", async () => {
    fakeCanvas(graphics("Apple GPU", false));
    open();
    await live();
  });

  it.each([
    ["there is no WebGL", () => fakeCanvas(() => null)],
    ["the processor would have to draw it", () => fakeCanvas(graphics("Google SwiftShader"))],
    ["the unnamed card is really the processor", () => fakeCanvas(graphics("llvmpipe", false))],
    ["the device asks for less motion", () => calm(true)],
  ])("stays still when %s", async (_, given) => {
    given();
    open();
    await waitFor(() => expect(picture()).toBe("still"));
    expect(openStage).not.toHaveBeenCalled();
  });

  it("stays still when the 3D part cannot be opened", async () => {
    openStage.mockRejectedValue(new Error("offline"));
    open();
    await waitFor(() => expect(picture()).toBe("still"));
  });

  it("goes still when the graphics card gives up, and the form then logs in without it", async () => {
    open();
    await live();
    act(() => void (openStage.mock.calls[0]![0] as HTMLCanvasElement).dispatchEvent(new Event("webglcontextlost")));
    expect(picture()).toBe("still");
    send();
    expect(await screen.findByText("Today")).toBeTruthy();
    expect(stage.leave).not.toHaveBeenCalled();
  });

  it("is built again in the new colours when the look changes", async () => {
    open();
    await live();
    await act(async () => void (document.documentElement.dataset.palette = "snow"));
    await waitFor(() => expect(openStage).toHaveBeenCalledTimes(2));
    expect(stage.close).toHaveBeenCalledOnce();
  });

  it("is closed with the screen, also when it opens too late", async () => {
    const { unmount } = open();
    await live();
    unmount();
    expect(stage.close).toHaveBeenCalledOnce();

    let ready = (_: typeof stage) => {};
    openStage.mockReturnValue(new Promise((done) => (ready = done)));
    const late = open();
    await waitFor(() => expect(openStage).toHaveBeenCalledTimes(2));
    late.unmount();
    await act(async () => ready(stage));
    expect(stage.close).toHaveBeenCalledTimes(2);
  });
});

describe("logging in at the box", () => {
  it("stirs the cards with every letter of either field", async () => {
    open();
    await live();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "b" } });
    expect(stage.stir).toHaveBeenCalledTimes(2);
  });

  it("lets the box lead to Today and takes the form out of reach meanwhile", async () => {
    open();
    await live();
    expect(document.querySelector("[inert]")).toBeNull();
    send();
    await waitFor(() => expect(stage.leave).toHaveBeenCalledOnce());
    expect(document.querySelector(".account-paper[inert]")).toBeTruthy();
    expect(screen.queryByText("Today")).toBeNull();
    act(() => stage.leave.mock.calls[0]![0]());
    expect(screen.getByText("Today")).toBeTruthy();
  });

  it("leaves the box and the form as they are after a wrong password", async () => {
    signIn.mockResolvedValueOnce({ ok: false, status: 401, message: "email or password is wrong" });
    open();
    await live();
    send();
    expect((await screen.findByRole("alert")).textContent).toBe("email or password is wrong");
    expect(stage.leave).not.toHaveBeenCalled();
    expect(document.querySelector("[inert]")).toBeNull();
  });
});

describe("the other doors", () => {
  it("change the paper and keep the same box open", async () => {
    open();
    await live();
    fireEvent.click(screen.getByRole("link", { name: "Forgot your password?" }));
    expect(screen.getByRole("heading", { level: 1, name: "Reset your password" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a" } });
    expect(stage.stir).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("link", { name: "Back to log in" }));
    fireEvent.click(screen.getByRole("link", { name: "Sign up" }));
    expect(screen.getByRole("heading", { level: 1, name: "Sign up" })).toBeTruthy();
    expect(picture()).toBe("live");
    expect(openStage).toHaveBeenCalledOnce();
    expect(stage.close).not.toHaveBeenCalled();
  });
});

describe("looking at a card", () => {
  const sheet = () => screen.queryByRole("dialog");
  const pickInBox = (place?: number) => act(() => (openStage.mock.calls[0]![3] as (place?: number) => void)(place));

  it("zooms in on the picked card, explains it in place of the form, and goes back to the form as it was", async () => {
    open();
    await live();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.test" } });
    pickInBox(0);
    expect(stage.look).toHaveBeenLastCalledWith(0);
    expect(screen.getByRole("dialog", { name: "ながら while doing" }).textContent).toContain("音楽を聞きながら、勉強します。");
    expect(screen.getByLabelText("Email").closest("[inert]")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    expect(document.querySelector(".still-near")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(sheet()).toBeNull();
    expect(stage.look).toHaveBeenLastCalledWith(undefined);
    expect(document.querySelector("[inert]")).toBeNull();
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("a@b.test");
  });

  it.each([["the same card", 5], ["a place beside the cards", undefined]])("also goes back on a press on %s", async (_, place) => {
    open();
    await live();
    pickInBox(5);
    expect(sheet()).toBeTruthy();
    pickInBox(place);
    expect(sheet()).toBeNull();
  });

  it("goes back on Escape and on no other key", async () => {
    open();
    await live();
    pickInBox(5);
    fireEvent.keyDown(window, { key: "a" });
    expect(sheet()).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(sheet()).toBeNull();
  });

  it("shows the card large in the still picture", async () => {
    calm(true);
    open();
    await waitFor(() => expect(picture()).toBe("still"));
    fireEvent.click(document.querySelector(".still-part")!);
    expect(sheet()).toBeNull();
    fireEvent.click(document.querySelector('.still-card[data-place="1"] .grab-card')!);
    expect(screen.getByRole("dialog", { name: "ことができます can, be able to" })).toBeTruthy();
    expect(document.querySelector(".still-near")!.textContent).toBe("ことができます");
  });

  it("shows every card from the keyboard, one after the other", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Look at the cards" }));
    expect(screen.getByRole("dialog", { name: "ながら while doing" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next card" }));
    expect(screen.getByRole("dialog", { name: "ことができます can, be able to" })).toBeTruthy();
  });
});

describe("the still picture", () => {
  it("is the same box and ring, drawn with the look's own colours", () => {
    const { container } = render(<Still />);
    const [wide, tall] = [".still-wide", ".still-tall"].map((name) => container.querySelector(name)!);
    expect([wide, tall].map((scene) => scene!.querySelectorAll(".still-card").length)).toEqual([40, 26]);
    const places = (scene: Element) => [...scene.querySelectorAll<HTMLElement>(".still-part, .still-card:nth-child(4n)")].map((part) => part.getAttribute("style"));
    expect(places(wide!)).toMatchSnapshot();
    expect(places(tall!).slice(0, 8)).toMatchSnapshot();
    expect(container.querySelectorAll("svg")).toHaveLength(2);
    expect(wide!.querySelector("svg")!.outerHTML).toMatchSnapshot();
  });
});
