# Despliegue en Vercel y Render


| Parte | Plataforma | Dirección de ejemplo | 
| --- | --- | --- | 
| App web (Angular/Ionic, PWA) | **Vercel** | `https://sayc2.vercel.app` | 
| API REST (`server/`) | **Render**, *web service* | `https://sayc-api.onrender.com` | 
| MySQL 8 | **Render**, *private service* | (interna) | 

```
Navegador ──https──▶ Vercel (archivos de la app)
    │
    └──https + CORS──▶ Render: sayc-api ──red privada──▶ Render: sayc-mysql
```

- La app llama a la API **directamente** en su dirección pública de Render. Por eso la API debe permitir el origen de Vercel (CORS).
- MySQL **no tiene dirección pública**: solo la API lo alcanza, por la red privada de Render, con su nombre interno.
- Render no ofrece MySQL administrado. Por eso corre como servicio privado con disco. 
---

## Qué está preparado en el proyecto

| Archivo | Función |
| --- | --- |
| `render.yaml` | Blueprint de Render: crea `sayc-mysql` y `sayc-api` y los conecta. |
| `vercel.json` | Build, carpeta de salida `www`, rutas de la SPA y cabeceras del service worker. |
| `scripts/build-web.mjs` (`npm run build:web`) | Build de producción que incorpora la dirección de la API desde `SAYC_API_URL`. |
| `server/src/init-db.js` | Crea las tablas al primer arranque si la base está vacía (`DB_INIT`). |

### Variables de la API (Render)

| Variable | Valor en Render | Para qué |
| --- | --- | --- |
| `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Las rellena el Blueprint desde `sayc-mysql` | Conexión por la red privada |
| `DB_PORT` | `3306` | |
| `DB_INIT` | `schema` (o `demo`) | Crea las tablas si la base está vacía. Nunca toca una base que ya las tiene. |
| `DB_SSL`, `DB_SSL_CA` | Sin definir con la base interna | TLS para un MySQL externo ([opción B](#opción-b-mysql-fuera-de-render)) |
| `JWT_SECRET` | Generada por Render | Firma de las sesiones; 32 caracteres o más |
| `TRUST_PROXY` | `1` | Render pone un proxy delante. Sin esto, el límite de intentos de inicio de sesión contaría a todos los usuarios como uno solo. |
| `CORS_ORIGINS` | Las direcciones de Vercel, separadas por comas | Orígenes que pueden llamar a la API |
| `PORT` | No la definas: la pone Render | |

### Variable de la app (Vercel)

| Variable | Valor | Para qué |
| --- | --- | --- |
| `SAYC_API_URL` | `https://sayc-api.onrender.com` | Dirección de la API incorporada al build. Debe ser `https` y sin `/api/v1`. |

La dirección queda fija en el build: **si cambia, hay que volver a desplegar en Vercel**. Cada usuario puede usar otra dirección desde **Conexión** en la pantalla de inicio de sesión; la que guarde tiene prioridad.

---