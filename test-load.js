import http from 'k6/http';
import { check, sleep } from 'k6';

// Run with the app already started (npm run start:dev):
//   k6 run test-load.js
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3030';

export const options = {
  // a. Load stages
  stages: [
    { duration: '15s', target: 50 }, // Ramp-up: 0 -> 50 VUs over 15s
    { duration: '30s', target: 50 }, // Steady load: hold 50 VUs for 30s
    { duration: '15s', target: 0 }, // Ramp-down: 50 -> 0 VUs over 15s
  ],

  // b. Thresholds
  thresholds: {
    http_req_duration: ['p(95)<250'], // 95% of requests must finish under 250ms
    http_req_failed: ['rate<0.02'], // failure rate must stay below 2%
  },
};

// c. Test scenario for every VU: browse the game catalog, then sleep 0.5s
export default function () {
  const res = http.get(`${BASE_URL}/games`);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'body is a game list': (r) => Array.isArray(r.json()),
  });

  sleep(0.5);
}
