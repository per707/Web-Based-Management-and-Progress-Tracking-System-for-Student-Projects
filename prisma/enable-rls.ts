import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Connecting to Supabase PostgreSQL...');

  // 1. Get all base tables in public schema
  const tables: Array<{ table_name: string }> = await prisma.$queryRawUnsafe(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
    ORDER BY table_name;
  `);

  console.log(`Found ${tables.length} tables in public schema:`);
  for (const t of tables) {
    console.log(` - ${t.table_name}`);
  }

  // 2. Enable RLS on each table
  console.log('\nEnabling Row Level Security (RLS) on all tables...');
  for (const t of tables) {
    await prisma.$executeRawUnsafe(`ALTER TABLE "public"."${t.table_name}" ENABLE ROW LEVEL SECURITY;`);
    console.log(` [OK] Enabled RLS on public."${t.table_name}"`);
  }

  // 3. Verify RLS status from pg_tables
  const rlsStatus: Array<{ tablename: string; rowsecurity: boolean }> = await prisma.$queryRawUnsafe(`
    SELECT tablename, rowsecurity 
    FROM pg_tables 
    WHERE schemaname = 'public'
    ORDER BY tablename;
  `);

  console.log('\nVerification of pg_tables rowsecurity:');
  for (const row of rlsStatus) {
    console.log(` - ${row.tablename}: RLS = ${row.rowsecurity ? 'ENABLED' : 'DISABLED'}`);
  }

  // 4. Test Prisma query to guarantee app can still read
  const userCount = await prisma.user.count();
  console.log(`\nPrisma sanity check: User count = ${userCount} (Prisma bypasses RLS successfully)`);
}

main()
  .catch((e) => {
    console.error('Error enabling RLS:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

