import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'https://sayc2.vercel.app').replace(/\/+$/, '');
const USER_EMAIL = __ENV.USER_EMAIL || 'admin@sayc.local';
const USER_PASSWORD = __ENV.USER_PASSWORD || 'admin123A!';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 20);
// Ajusta si tu endpoint de cobro difiere (ej. /api/v1/sales o /api/v1/charges)
const CHARGE_PATH = __ENV.CHARGE_PATH || '/api/v1/charges';
// Si tu búsqueda externa pasa por un endpoint del backend o proxy, ajústalo aquí
const FOOD_SEARCH_PATH = __ENV.FOOD_SEARCH_PATH || '/api/v1/products';

const loginDuration = new Trend('sayc_login_ms', true);
const meDuration = new Trend('sayc_me_ms', true);
const productsListDuration = new Trend('sayc_products_list_ms', true);
const thirdPartySearchDuration = new Trend('sayc_third_party_search_ms', true);
const productCreateDuration = new Trend('sayc_product_create_ms', true);
const chargeDuration = new Trend('sayc_charge_ms', true);

const loginSuccessRate = new Rate('sayc_login_ok');
const thirdPartyStatusRate = new Rate('sayc_third_party_ok');
const http4xx5xxCount = new Counter('sayc_http_4xx_5xx_total');

export const options = {
  stages: [
    { duration: '30s', target: Math.max(1, Math.floor(TARGET_VUS * 0.5)) },
    { duration: '1m', target: TARGET_VUS },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    sayc_login_ok: ['rate>0.99'],
    sayc_third_party_ok: ['rate>0.95'],
    http_req_duration: ['p(95)<1500', 'p(99)<3000'],
    sayc_products_list_ms: ['p(95)<1200'],
    sayc_third_party_search_ms: ['p(95)<2500'],
  },
};

function trackStatus(res) {
  if (res.status >= 400) {
    http4xx5xxCount.add(1, { status: String(res.status), url: res.url });
  }
}

export function setup() {
  const res = http.get(`${BASE_URL}/`);
  trackStatus(res);
  check(res, {
    'servicio web disponible (200/304)': (r) => r.status === 200 || r.status === 304,
  });
}

export default function () {
  let token = '';

  // 1. R2: Inicio de sesión (/api/v1/auth/login)
  group('R2 - Login y sesion', () => {
    const loginRes = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({ email: USER_EMAIL, password: USER_PASSWORD }),
      {
        headers: { 'Content-Type': 'application/json' },
        tags: { flow: 'R2_login' },
      }
    );
    trackStatus(loginRes);
    loginDuration.add(loginRes.timings.duration);

    let parsedToken = null;
    try {
      parsedToken = loginRes.json('token');
    } catch (_) {
      parsedToken = null;
    }

    const ok = check(loginRes, {
      'login responde 200': (r) => r.status === 200,
      'login devuelve JWT token': () => Boolean(parsedToken),
    });

    loginSuccessRate.add(ok);
    if (ok) {
      token = parsedToken;
    }
  });

  if (!token) {
    sleep(1);
    return;
  }

  const authParams = {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  };

  // Validación de sesión (/api/v1/auth/me) como hace HomePage.refresh()
  group('Home - Validar /api/v1/auth/me', () => {
    const meRes = http.get(`${BASE_URL}/api/v1/auth/me`, {
      ...authParams,
      tags: { flow: 'home_me' },
    });
    trackStatus(meRes);
    meDuration.add(meRes.timings.duration);

    check(meRes, {
      '/auth/me responde 200': (r) => r.status === 200,
    });
  });

  // 2. Lectura de inventario y búsqueda de productos / API de terceros
  let sampleProductId = null;

  group('Lectura y busqueda de productos', () => {
    const listRes = http.get(
      `${BASE_URL}/api/v1/products?limit=50&offset=0&sort=name&order=asc`,
      { ...authParams, tags: { flow: 'products_list' } }
    );
    trackStatus(listRes);
    productsListDuration.add(listRes.timings.duration);

    const listOk = check(listRes, {
      'GET /products responde 200': (r) => r.status === 200,
    });

    if (listOk) {
      try {
        const items = listRes.json();
        if (Array.isArray(items) && items.length > 0 && items[0].id) {
          sampleProductId = items[0].id;
        }
      } catch (_) {
        sampleProductId = null;
      }
    }

    const searchQueries = ['leche', 'pan', 'arroz', 'cafe', 'agua'];
    const q = searchQueries[(__VU + __ITER) % searchQueries.length];
    const searchRes = http.get(
      `${BASE_URL}${FOOD_SEARCH_PATH}?limit=50&offset=0&q=${encodeURIComponent(q)}&sort=name&order=asc`,
      { ...authParams, tags: { flow: 'product_search_external' } }
    );
    trackStatus(searchRes);
    thirdPartySearchDuration.add(searchRes.timings.duration);

    const externalOk = check(searchRes, {
      'busqueda responde 200': (r) => r.status === 200,
      'sin errores de pasarela 502/503/504': (r) => ![502, 503, 504].includes(r.status),
    });
    thirdPartyStatusRate.add(externalOk);
  });

  // 3. R4: Gestión de productos (POST /api/v1/products y limpieza DELETE)
  let createdId = null;

  group('R4 - Gestion de productos', () => {
    const skuSuffix = `${__VU}-${__ITER}-${Date.now()}`;
    const createPayload = JSON.stringify({
      product_name: `K6 Item ${skuSuffix}`,
      product_sell_price: 45.0,
      product_barcode: `750${String(Date.now()).slice(-9)}`,
      product_brand: 'SAYC-LoadTest',
      product_description: 'Producto generado en prueba de carga k6',
      product_costs: 30.0,
      product_current_stock: 15,
      product_min_stock: 5,
      product_api_origin: false,
    });

    const createRes = http.post(`${BASE_URL}/api/v1/products`, createPayload, {
      ...authParams,
      tags: { flow: 'R4_create_product' },
    });
    trackStatus(createRes);
    productCreateDuration.add(createRes.timings.duration);

    const createdOk = check(createRes, {
      'POST /products responde 200/201': (r) => r.status === 200 || r.status === 201,
    });

    if (createdOk) {
      try {
        createdId = createRes.json('id') || createRes.json('data.id') || null;
      } catch (_) {
        createdId = null;
      }
    }

    // Limpieza del registro de prueba para no inflar el inventario
    if (createdId) {
      const delRes = http.del(`${BASE_URL}/api/v1/products/${createdId}`, null, {
        ...authParams,
        tags: { flow: 'R4_cleanup_delete' },
      });
      trackStatus(delRes);
      check(delRes, {
        'DELETE /products/:id responde 200/204': (r) => r.status === 200 || r.status === 204,
      });
    }
  });

  // 4. R5: Cobro de productos (/charge -> endpoint de cobro configurado)
  group('R5 - Cobro de productos', () => {
    const targetId = sampleProductId || createdId || 'prod-test-id';
    const chargePayload = JSON.stringify({
      items: [
        {
          product_id: targetId,
          quantity: 1,
          unit_price: 45.0,
        },
      ],
      total: 45.0,
      payment_method: 'cash',
    });

    const chargeRes = http.post(`${BASE_URL}${CHARGE_PATH}`, chargePayload, {
      ...authParams,
      tags: { flow: 'R5_charge' },
    });
    trackStatus(chargeRes);
    chargeDuration.add(chargeRes.timings.duration);

    check(chargeRes, {
      'cobro responde 200/201': (r) => r.status === 200 || r.status === 201,
      'cobro sin error 5xx': (r) => r.status < 500,
    });
  });

  sleep(1);
}