#!/usr/bin/env node
import { main } from '../src/cli/main.js';
import { typed } from '../src/cli/say.js';

main(process.argv.slice(2)).catch((e) => {
  console.error(e instanceof TypeError || e instanceof ReferenceError ? e.stack : typed(e.message));
  process.exitCode = 1;
});
