// The storefront always uses the real Gateway and catalog.
const liveMode = true;
const useDemoData = false;
// Docker/Nginx proxies /api to the Gateway. Local static servers use localhost;
// deployed frontends call the public Gateway URL.
const localHost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const sameOriginGateway = localHost && window.location.port === "5173";
const gatewayOrigin = localHost
  ? (sameOriginGateway ? "" : "http://localhost:4100")
  : "https://uch-fyd.onrender.com";
window.UCHFYD_CONFIG = {
  apiBaseUrl: gatewayOrigin,
  demoMode: useDemoData,
  routes: {
    products: "/api/v1/catalogo/productos",
    categories: "/api/v1/catalogo/categorias",
    assistant: "/api/v1/catalogo/asistente",
    login: "/api/v1/identidad/login",
    register: "/api/v1/identidad/registro",
    me: "/api/v1/identidad/usuario",
    orders: "/api/v1/pedidos",
    // Identity and Administration are exposed by the same service.
    adminProducts: "/api/v1/identidad/administracion/productos",
    adminCategories: "/api/v1/identidad/administracion/categorias",
    adminOrders: "/api/v1/identidad/administracion/pedidos",
    adminUsers: "/api/v1/identidad/administracion/usuarios"
  }
};
