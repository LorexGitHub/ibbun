import type { WebRoute, Widget } from "@ibbun/slice";
import { ForgotPassword, Login, onTable, ResetPassword, SignUp } from "./auth-screens.tsx";
import { Settings } from "./settings.tsx";

export const routes: WebRoute[] = [
  { path: "/signup", component: onTable(SignUp) },
  { path: "/login", component: Login },
  { path: "/forgot-password", component: onTable(ForgotPassword) },
  { path: "/reset-password", component: onTable(ResetPassword) },
  { path: "/settings", component: Settings },
];

export const widgets: Widget[] = [{ slot: "welcome", component: SignUp }];
