const form = document.querySelector("#support-form");
const reason = document.querySelector("#support-reason");
const orderFields = document.querySelector("#support-order-fields");
const orderId = document.querySelector("#support-order-id");
const product = document.querySelector("#support-product");
const statusMessage = document.querySelector("#support-status");

function updateOrderFields() {
  const needsOrderDetails = ["refund", "not_received"].includes(reason.value);
  orderFields.hidden = !needsOrderDetails;
  orderId.required = needsOrderDetails;
  product.required = needsOrderDetails;
}

reason.addEventListener("change", updateOrderFields);

form.addEventListener("submit", event => {
  event.preventDefault();

  if (!form.reportValidity()) return;

  const reference = `AYU-${Date.now().toString(36).toUpperCase()}`;
  statusMessage.textContent = `Gracias. Tu consulta quedó preparada. Referencia: ${reference}.`;
  statusMessage.hidden = false;
  statusMessage.focus();
});

updateOrderFields();
