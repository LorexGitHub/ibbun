import { createElement } from "react";
import type { WebPart } from "@ibbun/slice";
import { CreditsPage } from "./credits-page.tsx";

export const routes: NonNullable<WebPart["routes"]> = [{ path: "/credits", component: () => createElement(CreditsPage), look: "karuta" }];
