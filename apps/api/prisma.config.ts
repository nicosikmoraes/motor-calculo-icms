import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // Na nuvem (Neon), a API usa a URL com pooling (DATABASE_URL) e as migrations usam a conexão
    // direta (DIRECT_URL), porque o pooler não mantém a sessão que o migrate precisa.
    // Localmente não há DIRECT_URL e vale a mesma DATABASE_URL.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL, // || : DIRECT_URL vazia também cai na DATABASE_URL
  },
});
