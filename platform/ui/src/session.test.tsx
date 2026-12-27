// why: @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionCount, SessionCountSlot, SessionTitle, SessionTitleSlot, SlotContext, useLeaveBy, WayOutContext, WidgetSlot, type WayOut } from "./index.ts";

afterEach(cleanup);

describe("a session's title and count", () => {
  it("stand in the bar's own places, and where they are written when there is no bar", () => {
    const { rerender } = render(<SessionTitle>New card</SessionTitle>);
    expect(screen.getByText("New card")).toBeTruthy();
    rerender(
      <>
        <header>
          <SessionTitleSlot />
          <SessionCountSlot />
        </header>
        <main>
          <SessionTitle>New card</SessionTitle>
          <SessionCount at={2} of={5} />
        </main>
      </>,
    );
    expect(screen.getByRole("main").textContent).toBe("");
    const bar = screen.getByRole("banner");
    expect(within(bar).getByText("New card").id).toBe("session-title");
    expect(within(bar).getByText("2 / 5").id).toBe("session-count");
  });
});

describe("the way out", () => {
  const Leaving = ({ way }: { way: WayOut | null }) => {
    useLeaveBy(way);
    return null;
  };

  it("is told once for each place it leads to, and taken back when the screen goes", () => {
    const leaveBy = vi.fn();
    const at = (way: WayOut | null) => (
      <WayOutContext value={leaveBy}>
        <Leaving way={way} />
      </WayOutContext>
    );
    const { rerender, unmount } = render(at({ to: "/reading", label: "All stories" }));
    rerender(at({ to: "/reading", label: "All stories" }));
    expect(leaveBy.mock.calls).toEqual([[{ to: "/reading", label: "All stories" }]]);
    leaveBy.mockClear();
    rerender(at({ to: "/reading/practice", label: "All stories" }));
    rerender(at({ to: "/reading/practice", label: "Practice texts" }));
    rerender(at(null));
    expect(leaveBy.mock.calls.filter(([way]) => way)).toEqual([[{ to: "/reading/practice", label: "All stories" }], [{ to: "/reading/practice", label: "Practice texts" }]]);
    leaveBy.mockClear();
    unmount();
    expect(leaveBy.mock.calls).toEqual([[null]]);
  });

  it("changes nothing outside a frame", () => {
    expect(() => render(<Leaving way={{ to: "/", label: "Done" }} />)).not.toThrow();
  });
});

describe("a place for a widget", () => {
  it("shows what the frame has for its name, and nothing without a frame", () => {
    const { container, rerender } = render(<WidgetSlot name="item-texts" />);
    expect(container.textContent).toBe("");
    rerender(
      <SlotContext value={(name) => <p>{`widget ${name}`}</p>}>
        <WidgetSlot name="item-texts" />
      </SlotContext>,
    );
    expect(container.textContent).toBe("widget item-texts");
  });
});
