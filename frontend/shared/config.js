// A standalone frontend deployment keeps the existing Render API URL.
// npm run dev serves both frontend and API from localhost:3000.
export const API_BASE_URL = typeof location !== 'undefined' &&
  ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '3000'
  ? '' : 'https://her-hack.onrender.com';
