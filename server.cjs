'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// server.cjs is strictly the production launcher; override any inherited dev NODE_ENV.
process.env.NODE_ENV = 'production';
if (!process.argv.includes('--prod')) {
  process.argv.push('--prod');
}

const serverEntryPath = path.resolve(__dirname, 'dist-server', 'server.mjs');
if (!fs.existsSync(serverEntryPath)) {
  console.error(
    `SmartSociety production server bundle not found at ${serverEntryPath}. Run "npm run build" before starting in production.`
  );
  process.exit(1);
}

const serverEntryUrl = pathToFileURL(serverEntryPath).href;

import(serverEntryUrl).catch((err) => {
  console.error('Failed to start SmartSociety production server:', err);
  process.exit(1);
});
