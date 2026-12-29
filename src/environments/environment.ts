// export const environment = {

//   production: false,

//   apiUrl: 'https://www.ocraiacxtech.co.in/forgeryu_api',

//   //javaBackendUrl: 'https://www.ocraiacxtech.co.in/document_forgery_api',

//   javaBackendUrl: 'http://localhost:9090',

// };



// Development: `ng serve --proxy-config proxy.conf.json` forwards
//   /api/*          -> Hector API              http://127.0.0.1:8100
//   /camdiag-api/*  -> Camera Diagnostics API  http://127.0.0.1:8000 (incl. WebSocket)
// so both base URLs stay relative and no CORS is needed.
export const environment = {
  production: false,
  /** Hector API base; routes are `${hectorApiUrl}/api/...`. '' = same origin. */
  hectorApiUrl: '',
  /** Camera Diagnostics API base (its routes have no /api prefix). */
  camdiagApiUrl: '/camdiag-api',
  /** WebSocket base for /live/stream. '' = derive from camdiagApiUrl + window.location. */
  camdiagWsUrl: '',
  /** How often the shared camera status chips refresh. */
  cameraStatusPollMs: 5000,
  /** Daily tab auto-refresh while it shows today (0 = off). */
  dailyRefreshMs: 15000,
};
