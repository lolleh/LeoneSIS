/**
 * API entry point: init central DB, bootstrap platform admin, start server.
 */
import { initCentral, central } from './db/central.js';
import { createApp } from './app.js';
import { config } from './config.js';
import { ensureBootstrapPlatformAdmin, ensureVambaPlatformAdmin } from './modules/platform.routes.js';
import { closeAllTenants } from './db/tenant.js';
import fs from 'node:fs';

async function main(): Promise<void> {
  fs.mkdirSync(config.uploads.dir, { recursive: true });
  await initCentral();
  await ensureBootstrapPlatformAdmin();
  await ensureVambaPlatformAdmin();

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[api] ${config.platform.name} API listening on http://localhost:${config.port} (${config.env})`);
  });

  const shutdown = async () => {
    console.log('[api] shutting down...');
    server.close();
    await closeAllTenants().catch(() => undefined);
    await central.end().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[api] fatal:', err);
  process.exit(1);
});
