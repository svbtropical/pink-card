import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { env } from '../config/env.js';
import * as schema from './schema.js';

const client = createClient({
  url: `file:${env.DATABASE_PATH}`,
});

export const db = drizzle(client, { schema });
export { client };
