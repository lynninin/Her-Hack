// Render and the Express dev server host both frontend and backend.
// Standalone Sites previews can use the existing public backend.
export const API_BASE_URL = typeof location !== 'undefined' &&
  (location.hostname.endsWith('.chatgpt.site') ||
   (['localhost','127.0.0.1'].includes(location.hostname) && location.port === '4173'))
  ? 'https://her-hack.onrender.com' : '';
