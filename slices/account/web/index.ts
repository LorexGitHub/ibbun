import type { WebRoute, Widget } from "@ibbun/slice";
import { ForgotPassword, Login, onTable, ResetPassword, SignUp } from "./auth-screens.tsx";
import { Settings } from "./settings.tsx";

export const routes: WebRoute[] = [
  { path: "/signup", component: onTable(SignUp), look: "karuta" },
  { path: "/login", component: Login, look: "karuta" },
  { path: "/forgot-password", component: onTable(ForgotPassword), look: "karuta" },
  { path: "/reset-password", component: onTable(ResetPassword), look: "karuta" },
  { path: "/settings", component: Settings },
];

export const widgets: Widget[] = [{ slot: "welcome", component: SignUp }];
