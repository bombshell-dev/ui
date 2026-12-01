import { createTerm } from '@bomb.sh/tty';
import { report } from './report.mjs';

await createTerm({ width: 80, height: 24 });
report();
