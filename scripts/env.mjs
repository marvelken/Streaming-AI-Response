import { execSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { chromium } from '@playwright/test';

const sh = (c) => execSync(c, { encoding: 'utf8' }).trim();
const browser = await chromium.launch();
const chromiumVersion = browser.version();
await browser.close();

const ls = JSON.parse(sh('npm ls --depth=0 --json'));
const installed = Object.fromEntries(Object.entries(ls.dependencies).map(([k, v]) => [k, v.version]));

const env = {
  recordedAt: new Date().toISOString(),
  machine: { model: sh('sysctl -n hw.model'), cpu: sh('sysctl -n machdep.cpu.brand_string'), memoryBytes: os.totalmem(), memoryGB: os.totalmem() / 2 ** 30 },
  macOS: { productVersion: sh('sw_vers -productVersion'), buildVersion: sh('sw_vers -buildVersion') },
  node: process.version,
  npm: sh('npm -v'),
  chromium: chromiumVersion,
  installed,
};
writeFileSync('results/env.json', JSON.stringify(env, null, 2));
console.log(JSON.stringify(env, null, 2));
