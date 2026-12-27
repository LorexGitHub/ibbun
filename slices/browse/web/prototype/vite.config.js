const cdn = "https://cdn.jsdelivr.net/npm/three@0.170.0/";
export default { resolve: { alias: [{ find: /^three\/addons\//, replacement: `${cdn}examples/jsm/` }, { find: /^three$/, replacement: `${cdn}build/three.module.min.js` }] } };
