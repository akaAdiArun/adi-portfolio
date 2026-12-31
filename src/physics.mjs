// Webpack loads and instantiates the external WASM before this module resolves.
// React Three Rapier still calls the compatibility package's async init hook.
export * from '@dimforge/rapier3d'
export async function init() {}
