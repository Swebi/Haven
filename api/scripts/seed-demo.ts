import { prisma } from '../src/lib/prisma.js';
import { ensureDemoLedger } from '../src/services/demo-seed.js';

const result = await ensureDemoLedger({ reset: true });
console.log(`Demo ledger reset: ${result.payments} fictional payments on demo@haven.local.`);
await prisma.$disconnect();
