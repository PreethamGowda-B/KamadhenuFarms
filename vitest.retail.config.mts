import {defineConfig} from 'vitest/config';
import {fileURLToPath} from 'node:url';
export default defineConfig({resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}},test:{include:['src/lib/retailer*.test.ts','src/lib/admin-routing.test.ts','src/lib/admin-onboard.test.ts']}});
