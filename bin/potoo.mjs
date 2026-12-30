#!/usr/bin/env node
import { main } from '../src/cli/main.js';

main(process.argv.slice(2)).catch((e) => {
  console.error(e instanceof TypeError || e instanceof ReferenceError ? e.stack : e.message);
  process.exitCode = 1;
});
