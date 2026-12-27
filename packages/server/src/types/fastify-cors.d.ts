/**
 * Ambient module definition for `fastify-cors`. We only need the registration side-effect inside
 * tests and the lightweight server bundle, so a placeholder keeps TypeScript satisfied without
 * reaching for the upstream community types.
 */
declare module 'fastify-cors';

// TODO - (info) Swap to Fastify's official `@fastify/cors` plugin once migration plans settle.
