// k6 Load Testing Script for Student Project Management System
// Usage: k6 run load-test.js
// Or with Docker: docker run --rm -i grafana/k6 run - <load-test.js

import http from 'k6/http';
import { check, sleep, group } from 'k6';

export const options = {
  // Test Scenario: Simulating Normal Load -> Ramp Up -> Spike (10 mins before deadline)
  stages: [
    { duration: '30s', target: 20 },   // Warm-up to 20 users
    { duration: '1m', target: 100 },   // Standard concurrent traffic (100 users)
    { duration: '30s', target: 300 },  // Traffic Spike (300 concurrent requests right before deadline)
    { duration: '1m', target: 300 },   // Sustained high load
    { duration: '30s', target: 0 },    // Cool-down
  ],
  thresholds: {
    // 95% of requests must complete under 1500ms
    http_req_duration: ['p(95)<1500'],
    // Less than 1% of requests should fail
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  // 1. Dashboard View (High traffic)
  group('Dashboard Overview', function () {
    const res = http.get(`${BASE_URL}/dashboard`);
    check(res, {
      'dashboard status 200': (r) => r.status === 200,
    });
  });

  sleep(1);

  // 2. Project Directory Search & Filtering (Read-Heavy)
  group('Projects Directory Search', function () {
    const searchTerms = ['ระบบ', 'คอมพิวเตอร์', 'นวัตกรรม', 'AI'];
    const term = searchTerms[Math.floor(Math.random() * searchTerms.length)];

    const res = http.get(`${BASE_URL}/projects?q=${encodeURIComponent(term)}&advisor=ALL`);
    check(res, {
      'projects directory status 200': (r) => r.status === 200,
      'response time < 1000ms': (r) => r.timings.duration < 1000,
    });
  });

  sleep(1.5);

  // 3. Deliverable Submission Box View
  group('Deliverable Task Page', function () {
    const chapters = ['CH1', 'CH2', 'CH3', 'CH4', 'CH5'];
    const ch = chapters[Math.floor(Math.random() * chapters.length)];

    const res = http.get(`${BASE_URL}/chapters/${ch}`);
    check(res, {
      'chapter page status 200': (r) => r.status === 200,
    });
  });

  sleep(2);
}

