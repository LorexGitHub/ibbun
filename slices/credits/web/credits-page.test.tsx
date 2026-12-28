import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CreditEntry } from "../contract.ts";
import { routes } from "./index.ts";
import { CreditsState, loadCredits } from "./credits-page.tsx";

const jmdict: CreditEntry = { name: "JMdict", licenceName: "EDRDG Licence (CC BY-SA 4.0)", url: "https://www.edrdg.org/jmdict", version: "2026-11-02", appliedAt: "2026-11-02T00:00:00.000Z" };
const tatoeba: CreditEntry = { name: "Tatoeba", licenceName: "CC BY 2.0 FR", url: "https://tatoeba.org/", version: null, appliedAt: null };
const html = renderToString(<CreditsState credits={[jmdict, tatoeba]} onRetry={() => undefined} />);

describe("Credits page", () => {
  it("links each source and shows its licence, live version and date", () => {
    expect(html).toContain('<a href="https://www.edrdg.org/jmdict">JMdict</a>');
    expect(html).toContain("EDRDG Licence (CC BY-SA 4.0)");
    expect(html).toContain("2026-11-02 · 2026-11-02");
  });

  it("lies on the karuta table, the live version named for a phone, where the heads are out of sight", () => {
    expect(routes).toEqual([{ path: "/credits", component: expect.any(Function), look: "karuta" }]);
    expect(html).toContain('class="mat-screen table-screen"');
    expect(html).toContain('<td data-head="Live version">2026-11-02 · 2026-11-02</td>');
  });

  it("names a source with no import yet", () => {
    expect(html).toContain("Tatoeba");
    expect(html).toContain("not imported yet");
  });

  it("shows the date alone for a source applied with no version", () => {
    const undated = renderToString(<CreditsState credits={[{ ...jmdict, version: null }]} onRetry={() => undefined} />);
    expect(undated).toContain('<td data-head="Live version">2026-11-02</td>');
    expect(undated).not.toContain("not imported yet");
  });

  it("says levels are estimates and credits Waller and stephenmk with links", () => {
    expect(html).toContain("estimate");
    expect(html).toContain('<a href="http://www.tanos.co.uk/jlpt/">Jonathan Waller</a>');
    expect(html).toContain('<a href="https://github.com/stephenmk/yomitan-jlpt-vocab">stephenmk</a>');
  });

  it("carries no UniDic notice", () => {
    expect(html).not.toMatch(/unidic/i);
    expect(html).not.toContain("National Institute for Japanese Language and Linguistics");
    expect(html).not.toContain("Neither the name of the copyright holder");
  });
});

const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("loading the Credits page", () => {
  it.each([["loading", null], ["failed", "failed"], ["loaded", [jmdict]]] as const)("links the open source licences in a tab of their own while %s", (_, credits) => {
    const page = renderToString(<CreditsState credits={credits === null || credits === "failed" ? credits : [...credits]} onRetry={() => undefined} />);
    expect(page).toContain('<a href="/licences.txt" target="_blank" rel="noreferrer">Open source licences</a>');
  });

  it("shows a loading line, then the credits, or an alert when they failed", () => {
    const retry = () => undefined;
    expect(renderToString(<CreditsState credits={null} onRetry={retry} />)).toContain("Loading credits");
    expect(renderToString(<CreditsState credits="failed" onRetry={retry} />)).toContain("The credits did not load");
    expect(renderToString(<CreditsState credits={[jmdict]} onRetry={retry} />)).toContain("JMdict");
  });

  it("parses a good response", async () => {
    expect(await loadCredits(reply({ credits: [jmdict] }))).toEqual([jmdict]);
  });

  it("fails on an unknown key, a blank name, a non-http url and an oversized list", async () => {
    expect(await loadCredits(reply({ credits: [jmdict], extra: 1 }))).toBe("failed");
    expect(await loadCredits(reply({ credits: [{ ...jmdict, extra: 1 }] }))).toBe("failed");
    expect(await loadCredits(reply({ credits: [{ ...jmdict, name: "  " }] }))).toBe("failed");
    expect(await loadCredits(reply({ credits: [{ ...jmdict, url: "javascript:alert(1)" }] }))).toBe("failed");
    expect(await loadCredits(reply({ credits: Array.from({ length: 101 }, () => jmdict) }))).toBe("failed");
  });

  it("fails on an error status, a malformed body and a network error", async () => {
    expect(await loadCredits(reply({}, 500))).toBe("failed");
    expect(await loadCredits(reply({ credits: [{ name: 1 }] }))).toBe("failed");
    expect(await loadCredits((async () => Promise.reject(new Error("offline"))) as typeof fetch)).toBe("failed");
  });
});
