// Only the production Vercel build applies narrow, additive migrations.
// Local/preview builds never write to a production database.
const { spawnSync } = require('node:child_process');
if (process.env.VERCEL_ENV === 'production') {
  for (const file of ['prisma/product-reviews.sql', 'prisma/premium-experience.sql', 'prisma/retail-prices.sql']) {
    const run = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'db', 'execute', '--schema', 'prisma/schema.prisma', '--file', file], { stdio: 'inherit' });
    if (run.status !== 0) {
      console.error('Additive migration failed; previous deployment remains available.');
      process.exit(run.status || 1);
    }
  }
}
