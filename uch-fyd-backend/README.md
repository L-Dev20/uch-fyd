# UCH-FyD backend

Backend SOA para UCH-FyD:

```text
Frontend → API Gateway → Identidad/Admin → MongoDB Atlas
                       → Catálogo ────────┐
                       → Pedidos ─────────┴→ MySQL (Aiven)
```

El Gateway enruta las solicitudes; cada servicio conserva su API y responsabilidad. Identidad/Admin gestiona cuentas y JWT en MongoDB. Catálogo gestiona productos y categorías; Pedidos valida compras, controla el stock mediante transacciones y aplica idempotencia. Catálogo y Pedidos comparten MySQL.

## Desarrollo local

Requiere Node.js 20 o posterior y Docker Desktop.

```powershell
Copy-Item .env.example .env
```

Completa los valores locales de `.env` y levanta MySQL:

```powershell
docker compose up -d mysql
```

Luego, desde esta carpeta:

```powershell
npm ci
npm run dev
```

El backend inicia Gateway en `4100`, Identidad/Admin en `4101`, Catálogo en `4102` y Pedidos en `4103`. `docker-compose.yml` levanta MySQL y phpMyAdmin; el backend se ejecuta con Node mediante `npm run dev`. Para probar MySQL sin iniciar los servicios:

```powershell
npm run db:check
```

El frontend puede servirse con Live Server. En local usa el Gateway en `http://localhost:4100`.

Para habilitar el asistente local, añade `OPENAI_API_KEY` a `.env`. `OPENAI_MODEL` selecciona el modelo de OpenAI; el valor de ejemplo es `gpt-4o-mini` y puede cambiarse por un modelo disponible en tu cuenta. No compartas ni subas la clave.

## Despliegue Render + Railway + Vercel

El despliegue conserva cuatro servicios: Gateway en Render; Identidad/Admin, Catálogo y Pedidos en Railway. El navegador usa el Gateway; el Gateway llama a las URLs HTTPS públicas de los servicios Railway.

Configura `NODE_ENV=production` en los cuatro servicios. Render y Railway asignan `PORT`; cada servidor lo usa automáticamente. En Railway, selecciona `uch-fyd-backend` como raíz y configura un comando de inicio por servicio:

| Servicio | Comando |
|---|---|
| Gateway (Render) | `npm run gateway` |
| Identidad/Admin (Railway) | `npm run identity` |
| Catálogo (Railway) | `npm run catalog` |
| Pedidos (Railway) | `npm run orders` |

Variables por servicio:

| Variable | Gateway | Identidad/Admin | Catálogo | Pedidos |
|---|---:|---:|---:|---:|
| `IDENTITY_URL`, `CATALOG_URL`, `ORDERS_URL` | URLs HTTPS Railway | `CATALOG_URL`, `ORDERS_URL` | — | — |
| `MONGODB_URL` | — | URI de MongoDB Atlas | — | — |
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | — | — | Aiven | Aiven |
| `MYSQL_SSL_MODE=REQUIRED` | — | — | Sí | Sí |
| `MYSQL_SSL_CA` | — | — | Certificado CA PEM de Aiven | Certificado CA PEM de Aiven |
| `JWT_SECRET` | — | Sí | — | El mismo valor que Identidad |
| `INTERNAL_SERVICE_KEY` | — | Sí | Sí | Sí |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | — | — | Asistente (opcional) | — |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | — | Sí | — | — |
| `ALLOWED_ORIGIN` | Dominio exacto de Vercel | — | — | — |

`MYSQL_SSL_CA` debe contener el certificado CA PEM como variable privada; también se admite una ruta de certificado mediante `MYSQL_SSL_CA_PATH` si el archivo se incluye de forma segura en el runtime. No desactives la verificación TLS. No compartas ni subas `.env`, contraseñas, URI de MongoDB, claves JWT ni certificados privados.

Atlas debe permitir conexiones desde la salida de Railway. Render no comparte la red privada de Railway; usa las URLs HTTPS de Railway en las variables del Gateway y de Identidad/Admin. No uses `localhost` para conectar servicios desplegados en plataformas distintas.

Vercel sirve el frontend y debe llamar a la URL pública HTTPS del Gateway. El frontend no debe contener secretos. El Gateway limita CORS al origen configurado en `ALLOWED_ORIGIN`.

El asistente se ejecuta dentro de Catálogo y expone `POST /api/v1/catalogo/asistente` a través del Gateway. Configura `OPENAI_API_KEY` como variable privada en el entorno local y en el servicio Catálogo de Railway; nunca en el frontend. El endpoint recomienda productos activos con stock y devuelve sus datos vigentes desde MySQL. La consulta de cupones no está implementada y el asistente debe indicarlo en vez de inventar promociones.

La administración se sirve como una página separada en `/admin.html`. Sus rutas de productos requieren un JWT de administrador: `GET /api/v1/identidad/administracion/productos` acepta `q`, `page` y `limit`; `PATCH /api/v1/identidad/administracion/productos/:id` actualiza campos y permite activar/desactivar; `DELETE` elimina definitivamente el producto. Las líneas de pedidos guardan su nombre y precio históricos y no se eliminan al borrar el producto.

Catálogo crea/ajusta sus tablas y categorías al iniciar. Pedidos crea/ajusta las tablas de pedidos e idempotencia al iniciar. Conserva respaldos de datos antes de cambiar de entorno.

## Scripts disponibles

- `npm run dev`: inicia los cuatro servicios localmente.
- `npm run gateway`, `npm run identity`, `npm run catalog`, `npm run orders`: inicia un servicio.
- `npm run db:check`: comprueba la conexión MySQL configurada.

Los endpoints públicos están versionados bajo `/api/v1`: `/identidad`, `/catalogo` y `/pedidos`, todos a través del Gateway. Cada servicio también expone `/health`.
