const CONFIG = window.UCHFYD_CONFIG;
const routes = CONFIG.routes;
const $ = selector => document.querySelector(selector);
const state = {
  token: null,
  section: "products",
  productPage: 1,
  productTotal: 0,
  products: [],
  editingProduct: null,
  showProductForm: false,
  orders: null,
  users: null,
  listPage: 1,
  search: { products: "", orders: "", users: "" },
  requestId: 0
};
const pageSize = 10;
let productSearchTimer;

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function money(value) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
}

function showFeedback(message, kind = "") {
  const feedback = $("#admin-feedback");
  feedback.textContent = message;
  feedback.className = `admin-feedback ${kind}`.trim();
}

function redirectToStore(reason, requireLogin = true) {
  const query = new URLSearchParams();
  if (requireLogin) query.set("login", "admin");
  if (reason) query.set("session", reason);
  const suffix = query.toString();
  window.location.replace(`./index.html${suffix ? `?${suffix}` : ""}`);
}

function expireSession() {
  localStorage.removeItem("uchfyd-token");
  localStorage.removeItem("uchfyd-user");
  redirectToStore("expired");
}

function handleRequestError(error) {
  if (error.status === 401) {
    expireSession();
    return;
  }
  if (error.status === 403) {
    localStorage.removeItem("uchfyd-token");
    localStorage.removeItem("uchfyd-user");
    redirectToStore("forbidden");
    return;
  }
  showFeedback(error.message || "No se pudo completar la solicitud.", "error");
}

function request(path, options = {}) {
  return window.UCHFYD_API.request(path, { ...options, token: state.token });
}

async function verifySession() {
  if (state.authCheck) return state.authCheck;
  const token = localStorage.getItem("uchfyd-token");
  if (!token) {
    redirectToStore("expired");
    return false;
  }
  state.authCheck = (async () => {
    try {
      state.token = token;
      const result = await request(routes.me);
      const user = result.user || result.usuario;
      if (!user || !["admin", "administrador", "ADMIN"].includes(user.role || user.rol)) {
        localStorage.removeItem("uchfyd-token");
        localStorage.removeItem("uchfyd-user");
        redirectToStore("forbidden");
        return false;
      }
      state.token = token;
      localStorage.setItem("uchfyd-user", JSON.stringify(user));
      $("#admin-user-name").textContent = user.name || user.nombre || user.email || "Administrador";
      $("#admin-loading").hidden = true;
      $("#admin-app").hidden = false;
      return true;
    } catch (error) {
      if (error.status === 401) expireSession();
      else {
        $("#admin-loading-message").textContent = error.message || "No se pudo verificar la sesión.";
        $("#admin-retry").hidden = false;
      }
      return false;
    } finally {
      state.authCheck = null;
    }
  })();
  return state.authCheck;
}

function paginationMarkup(page, total, onAttribute) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return "";
  return `<button type="button" ${onAttribute}="${page - 1}" ${page <= 1 ? "disabled" : ""}>Anterior</button>
    <span aria-live="polite">Página ${page} de ${pages}</span>
    <button type="button" ${onAttribute}="${page + 1}" ${page >= pages ? "disabled" : ""}>Siguiente</button>`;
}

function renderProductRows() {
  const products = state.products;
  const editing = state.showProductForm ? state.editingProduct : null;
  const form = state.showProductForm ? `
    <form id="admin-product-form" class="admin-form">
      <div class="admin-form-grid">
        <label class="form-field">Nombre<input name="name" value="${safe(editing?.name || "")}" maxlength="255" required /></label>
        <label class="form-field">Categoría<div class="admin-category-editor"><select id="product-category" name="category" required><option value="">Cargando categorías…</option></select><button class="admin-secondary-button" type="button" data-show-category>+ Nueva</button></div></label>
        <label class="form-field">Descripción<textarea name="description" rows="3" maxlength="2000">${safe(editing?.description || "")}</textarea></label>
        <label class="form-field">Precio (ARS)<input name="price" type="number" min="0" step="0.01" value="${safe(editing?.price ?? "")}" required /></label>
        <label class="form-field">Stock<input name="stock" type="number" min="0" step="1" value="${safe(editing?.stock ?? 0)}" required /></label>
        <label class="form-field">Imagen (URL)<input name="imageUrl" type="url" maxlength="2048" value="${safe(editing?.imageUrl || "")}" placeholder="https://..." /></label>
        <label class="check-row admin-active"><input name="active" type="checkbox" ${editing?.active !== false ? "checked" : ""} /> Producto activo en la tienda</label>
      </div>
      <div class="admin-form-actions">
        <button class="admin-primary-button" type="submit">${editing ? "Guardar cambios" : "Crear producto"}</button>
        <button class="admin-secondary-button" type="button" data-cancel-product>Cancelar</button>
      </div>
      <div id="new-category-row" class="admin-category-create" hidden>
        <label class="form-field">Nombre de la nueva categoría<input id="new-category-name" maxlength="120" /></label>
        <button class="admin-secondary-button" type="button" data-save-category>Guardar categoría</button>
      </div>
    </form>` : "";
  const table = products.length ? `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead><tr><th>PRODUCTO</th><th>PRECIO</th><th>STOCK</th><th>ESTADO</th><th>ACCIONES</th></tr></thead>
        <tbody>${products.map(product => `<tr>
          <td><span class="admin-product"><span class="admin-swatch">${safe(product.category.slice(0, 1).toUpperCase())}</span><span>${safe(product.name)}<small class="account-email">${safe(product.category)}</small></span></span></td>
          <td>${money(product.price)}</td><td>${Number(product.stock)} u.</td>
          <td><span class="stock-status ${product.active ? "" : "out"}">${product.active ? (product.stock ? "Activo" : "Sin stock") : "Desactivado"}</span></td>
          <td class="admin-row-actions">
            <button class="admin-action" type="button" data-edit-product="${safe(product.id)}">Editar</button>
            <button class="admin-action" type="button" data-toggle-product="${safe(product.id)}" data-active="${!product.active}">${product.active ? "Desactivar" : "Activar"}</button>
            <button class="admin-action admin-delete-action" type="button" data-delete-product="${safe(product.id)}">Eliminar</button>
          </td>
        </tr>`).join("")}</tbody>
      </table>
    </div>` : `<p class="admin-empty">${state.search.products ? "No encontramos productos con esa búsqueda." : "Todavía no hay productos."}</p>`;
  $("#admin-content").innerHTML = `${form}${table}`;
  $("#admin-pagination").innerHTML = paginationMarkup(state.productPage, state.productTotal, "data-product-page");
  if (state.showProductForm) loadCategories(editing?.category || "").catch(handleRequestError);
}

async function loadProducts(page = 1) {
  state.productPage = page;
  const requestId = ++state.requestId;
  showFeedback("Cargando productos…");
  $("#admin-content").innerHTML = "";
  $("#admin-pagination").innerHTML = "";
  const query = new URLSearchParams({
    page: String(page),
    limit: String(pageSize),
    q: state.search.products
  });
  try {
    const result = await request(`${routes.adminProducts}?${query}`);
    if (requestId !== state.requestId) return;
    state.products = result.items || [];
    state.productTotal = Number(result.total) || 0;
    state.productPage = Number(result.page) || page;
    showFeedback(`${state.productTotal} productos`);
    renderProductRows();
  } catch (error) {
    if (requestId === state.requestId) handleRequestError(error);
  }
}

async function loadCategories(selected = "") {
  const result = await request(routes.categories);
  const categories = (result.items || result.categorias || [])
    .map(category => category.name || category.nombre)
    .filter(Boolean);
  if (selected && !categories.includes(selected)) categories.unshift(selected);
  const select = $("#product-category");
  if (!select) return;
  select.innerHTML = categories.map(name => `<option value="${safe(name)}">${safe(name)}</option>`).join("");
  select.disabled = categories.length === 0;
  select.value = selected || categories[0] || "";
}

function visibleOrders() {
  const search = state.search.orders.trim().toLocaleLowerCase("es");
  return (state.orders || []).filter(order => {
    const text = [
      order.id, order.numero, order.cliente, order.estado, order.status,
      order.total, order.createdAt
    ].join(" ").toLocaleLowerCase("es");
    return !search || text.includes(search);
  });
}

function renderOrders() {
  const orders = visibleOrders();
  const pages = Math.max(1, Math.ceil(orders.length / pageSize));
  state.listPage = Math.min(state.listPage, pages);
  const rows = orders.slice((state.listPage - 1) * pageSize, state.listPage * pageSize);
  $("#admin-content").innerHTML = rows.length ? `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead><tr><th>PEDIDO</th><th>CLIENTE</th><th>ESTADO</th><th>FECHA</th><th>TOTAL</th></tr></thead>
        <tbody>${rows.map(order => `<tr>
          <td>${safe(order.id || order.numero)}</td>
          <td>${safe(order.cliente || "Cuenta no disponible")}</td>
          <td>${safe(order.estado || order.status || "Recibido")}</td>
          <td>${order.createdAt ? safe(new Date(order.createdAt).toLocaleDateString("es-AR")) : "—"}</td>
          <td>${money(order.total)}</td>
        </tr>`).join("")}</tbody>
      </table>
    </div>` : `<p class="admin-empty">${state.search.orders ? "No encontramos pedidos con esa búsqueda." : "Todavía no hay pedidos."}</p>`;
  $("#admin-pagination").innerHTML = paginationMarkup(state.listPage, orders.length, "data-list-page");
  showFeedback(`${orders.length} pedidos`);
}

async function loadOrders() {
  showFeedback("Cargando pedidos…");
  $("#admin-content").innerHTML = "";
  try {
    const result = await request(`${routes.adminOrders}?limit=500`);
    state.orders = result.items || result.pedidos || [];
    state.listPage = 1;
    renderOrders();
  } catch (error) {
    handleRequestError(error);
  }
}

function visibleUsers() {
  const search = state.search.users.trim().toLocaleLowerCase("es");
  return (state.users || []).filter(user => {
    const text = [user.name, user.email, user.role, user.active ? "activa" : "pendiente"]
      .join(" ").toLocaleLowerCase("es");
    return !search || text.includes(search);
  });
}

function renderUsers() {
  const users = visibleUsers();
  const pages = Math.max(1, Math.ceil(users.length / pageSize));
  state.listPage = Math.min(state.listPage, pages);
  const rows = users.slice((state.listPage - 1) * pageSize, state.listPage * pageSize);
  $("#admin-content").innerHTML = rows.length ? `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead><tr><th>CUENTA</th><th>ESTADO</th><th>ROL</th><th>ACCIONES</th></tr></thead>
        <tbody>${rows.map(user => `<tr>
          <td><span class="admin-product"><span class="admin-swatch">U</span><span>${safe(user.name)}<small class="account-email">${safe(user.email)}</small></span></span></td>
          <td><span class="stock-status ${user.active ? "" : "out"}">${user.active ? "Activa" : "Pendiente"}</span></td>
          <td>${safe(user.role)}</td>
          <td class="admin-row-actions">
            <button class="admin-action" type="button" data-user-action="active" data-user-id="${safe(user.id)}" data-value="${!user.active}">${user.active ? "Desactivar" : "Activar"}</button>
            <button class="admin-action" type="button" data-user-action="role" data-user-id="${safe(user.id)}" data-value="${user.role === "admin" ? "client" : "admin"}">${user.role === "admin" ? "Hacer cliente" : "Hacer admin"}</button>
          </td>
        </tr>`).join("")}</tbody>
      </table>
    </div>` : `<p class="admin-empty">${state.search.users ? "No encontramos cuentas con esa búsqueda." : "No hay cuentas registradas."}</p>`;
  $("#admin-pagination").innerHTML = paginationMarkup(state.listPage, users.length, "data-list-page");
  showFeedback(`${users.length} cuentas`);
}

async function loadUsers() {
  showFeedback("Cargando cuentas…");
  $("#admin-content").innerHTML = "";
  try {
    const result = await request(routes.adminUsers);
    state.users = result.items || result.usuarios || [];
    state.listPage = 1;
    renderUsers();
  } catch (error) {
    handleRequestError(error);
  }
}

function setSection(section) {
  state.section = section;
  state.listPage = 1;
  document.querySelectorAll(".admin-tab").forEach(tab => {
    const active = tab.dataset.adminTab === section;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  const headings = {
    products: ["Productos", "Buscá, activá, editá o eliminá productos.", "Buscar productos..."],
    orders: ["Pedidos", "Buscá pedidos por número, cliente o estado.", "Buscar pedidos..."],
    users: ["Cuentas", "Administrá activaciones y roles.", "Buscar cuentas..."]
  };
  const [title, description, placeholder] = headings[section];
  $("#admin-section-title").textContent = title;
  $("#admin-section-description").textContent = description;
  $("#admin-search").placeholder = placeholder;
  $("#admin-search").value = state.search[section];
  $("#admin-search").hidden = false;
  $(".admin-search").hidden = false;
  $("#new-product-button").hidden = section !== "products";
  if (section === "products") loadProducts(1);
  if (section === "orders") state.orders === null ? loadOrders() : renderOrders();
  if (section === "users") state.users === null ? loadUsers() : renderUsers();
}

async function saveProduct(event) {
  if (event.target.id !== "admin-product-form") return;
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  data.active = form.elements.active.checked;
  data.price = Number(data.price);
  data.stock = Number(data.stock);
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const editing = state.editingProduct;
    const path = editing
      ? `${routes.adminProducts}/${encodeURIComponent(editing.id)}`
      : routes.adminProducts;
    await request(path, {
      method: editing ? "PATCH" : "POST",
      body: JSON.stringify(data)
    });
    state.showProductForm = false;
    state.editingProduct = null;
    showFeedback(editing ? "Producto actualizado." : "Producto creado.", "success");
    await loadProducts(editing ? state.productPage : 1);
  } catch (error) {
    handleRequestError(error);
    button.disabled = false;
  }
}

async function handleProductAction(event) {
  if (event.target.closest("[data-show-category]")) {
    $("#new-category-row").hidden = false;
    $("#new-category-name").focus();
    return;
  }
  const saveCategory = event.target.closest("[data-save-category]");
  if (saveCategory) {
    const input = $("#new-category-name");
    const name = input.value.trim();
    if (name.length < 2 || name.length > 120) {
      showFeedback("El nombre de la categoría debe tener entre 2 y 120 caracteres.", "error");
      return;
    }
    saveCategory.disabled = true;
    try {
      const created = await request(routes.adminCategories, {
        method: "POST",
        body: JSON.stringify({ name })
      });
      await loadCategories(created.name || name);
      $("#new-category-row").hidden = true;
      input.value = "";
      showFeedback("Categoría creada.", "success");
    } catch (error) {
      handleRequestError(error);
    } finally {
      saveCategory.disabled = false;
    }
    return;
  }
  const edit = event.target.closest("[data-edit-product]");
  if (edit) {
    state.editingProduct = state.products.find(product => product.id === edit.dataset.editProduct) || null;
    state.showProductForm = Boolean(state.editingProduct);
    renderProductRows();
    $("#admin-product-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (event.target.closest("[data-cancel-product]")) {
    state.showProductForm = false;
    state.editingProduct = null;
    renderProductRows();
    return;
  }
  const toggle = event.target.closest("[data-toggle-product]");
  if (toggle) {
    toggle.disabled = true;
    try {
      await request(`${routes.adminProducts}/${encodeURIComponent(toggle.dataset.toggleProduct)}`, {
        method: "PATCH",
        body: JSON.stringify({ active: toggle.dataset.active === "true" })
      });
      showFeedback(toggle.dataset.active === "true" ? "Producto activado." : "Producto desactivado.", "success");
      await loadProducts(state.productPage);
    } catch (error) {
      handleRequestError(error);
      toggle.disabled = false;
    }
    return;
  }
  const remove = event.target.closest("[data-delete-product]");
  if (remove) {
    const product = state.products.find(item => item.id === remove.dataset.deleteProduct);
    if (!product || !window.confirm(`¿Eliminar definitivamente "${product.name}"? Esta acción no se puede deshacer.`)) return;
    remove.disabled = true;
    try {
      await request(`${routes.adminProducts}/${encodeURIComponent(product.id)}`, { method: "DELETE" });
      showFeedback("Producto eliminado definitivamente.", "success");
      await loadProducts(state.productPage);
    } catch (error) {
      handleRequestError(error);
      remove.disabled = false;
    }
  }
}

async function handleUserAction(button) {
  const action = button.dataset.userAction;
  const value = action === "active" ? button.dataset.value === "true" : button.dataset.value;
  button.disabled = true;
  try {
    await request(`${routes.adminUsers}/${encodeURIComponent(button.dataset.userId)}/${action === "active" ? "activar" : "rol"}`, {
      method: "PATCH",
      body: JSON.stringify(action === "active" ? { active: value } : { role: value })
    });
    showFeedback("Cuenta actualizada.", "success");
    await loadUsers();
  } catch (error) {
    handleRequestError(error);
    button.disabled = false;
  }
}

function bindEvents() {
  $("#admin-retry").addEventListener("click", () => {
    $("#admin-loading-message").textContent = "Verificando tu sesión de administración…";
    $("#admin-retry").hidden = true;
    verifySession().then(authorized => {
      if (authorized) setSection("products");
    });
  });
  document.querySelectorAll("[data-admin-tab]").forEach(tab => {
    tab.addEventListener("click", () => setSection(tab.dataset.adminTab));
  });
  $("#admin-logout").addEventListener("click", () => {
    localStorage.removeItem("uchfyd-token");
    localStorage.removeItem("uchfyd-user");
    redirectToStore("logout", false);
  });
  $("#new-product-button").addEventListener("click", () => {
    state.editingProduct = null;
    state.showProductForm = true;
    renderProductRows();
    $("#admin-product-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("#admin-search").addEventListener("input", event => {
    state.search[state.section] = event.target.value.trim();
    state.listPage = 1;
    if (state.section === "products") {
      state.requestId += 1;
      clearTimeout(productSearchTimer);
      productSearchTimer = setTimeout(() => loadProducts(1), 220);
    }
    if (state.section === "orders" && state.orders) renderOrders();
    if (state.section === "users" && state.users) renderUsers();
  });
  $("#admin-pagination").addEventListener("click", event => {
    const productPage = event.target.closest("[data-product-page]");
    if (productPage && !productPage.disabled) loadProducts(Number(productPage.dataset.productPage));
    const listPage = event.target.closest("[data-list-page]");
    if (listPage && !listPage.disabled) {
      state.listPage = Number(listPage.dataset.listPage);
      if (state.section === "orders") renderOrders();
      if (state.section === "users") renderUsers();
    }
  });
  $("#admin-content").addEventListener("click", async event => {
    if (state.section === "products") await handleProductAction(event);
    const userAction = event.target.closest("[data-user-action]");
    if (userAction) await handleUserAction(userAction);
  });
  $("#admin-content").addEventListener("submit", saveProduct);
}

window.addEventListener("storage", event => {
  if (event.key === "uchfyd-token" || event.key === "uchfyd-user") {
    if (!localStorage.getItem("uchfyd-token")) expireSession();
    else if (localStorage.getItem("uchfyd-token") !== state.token) verifySession();
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && state.token) verifySession();
});

async function init() {
  bindEvents();
  if (!await verifySession()) return;
  setSection("products");
}

init();
