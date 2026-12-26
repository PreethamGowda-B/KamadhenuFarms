// Only the production Vercel build applies the narrow, additive migration.
// Local/preview builds never write to a production database.
const { spawnSync } = require('node:child_process');
if (process.env.VERCEL_ENV === 'production') {
  const run = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'db', 'execute', '--schema', 'prisma/schema.prisma', '--file', 'prisma/product-reviews.sql'], { stdio: 'inherit' });
  if (run.status !== 0) {
    console.error('Product review migration failed; previous deployment remains available.');
    process.exit(run.status || 1);
  }
}
