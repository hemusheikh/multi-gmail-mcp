import { getDatabase, closeDatabase } from '../src/db/index.js';
await getDatabase(); console.log('Database migrations applied.'); await closeDatabase();
