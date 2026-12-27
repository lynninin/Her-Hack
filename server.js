import { app, startServer } from './backend/server.js';
export { app };
if (import.meta.main) startServer();
