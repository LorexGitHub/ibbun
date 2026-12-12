// why: Lambda's Node runtime looks only for .js, .mjs and .cjs handlers; Node strips the types from lambda.ts.
export { handler } from "./lambda.ts";
