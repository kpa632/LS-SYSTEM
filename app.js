// --- ESTADO INICIAL ---
let inventario = JSON.parse(localStorage.getItem("inventario")) || [];
let clientes = JSON.parse(localStorage.getItem("clientes")) || [];
let tasaBCV = parseFloat(localStorage.getItem("tasaBCV")) || 36.50;
let numeroFactura = parseInt(localStorage.getItem("numeroFactura")) || 1;
let itemsFactura = [];

// --- INICIALIZACIÓN ---
document.addEventListener("DOMContentLoaded", () => {
  cargarTasa();
  actualizarNumeroFacturaVisor();

  const campoFecha = document.getElementById("fechaFactura");
  if (campoFecha) {
    campoFecha.value = new Date().toISOString().split('T')[0];
  }

  if (document.getElementById("tablaInventario")) renderizarInventario();
  if (document.getElementById("selectProducto")) cargarComboProductos();
  if (document.getElementById("tablaClientes")) renderizarClientes();
});

// --- LÓGICA DE INVENTARIO ---

function agregarProducto() {
  const nombreInput = document.getElementById("nombre").value.trim();
  const cantidadInput = parseInt(document.getElementById("cantidad").value);
  const costoInput = parseFloat(document.getElementById("costoUSD").value);
  const precioInput = parseFloat(document.getElementById("precioUSD").value);

  if (!nombreInput || isNaN(cantidadInput) || isNaN(costoInput) || isNaN(precioInput)) {
    alert("Por favor completa todos los campos con datos válidos.");
    return;
  }

  const indexExistente = inventario.findIndex(p => p.nombre.toLowerCase() === nombreInput.toLowerCase());

  if (indexExistente !== -1) {
    inventario[indexExistente].cantidad += cantidadInput;
    inventario[indexExistente].costoUSD = costoInput;
    inventario[indexExistente].precioUSD = precioInput;

    alert(`¡Stock actualizado! Se añadieron ${cantidadInput} unidades a "${inventario[indexExistente].nombre}". Nuevo total: ${inventario[indexExistente].cantidad}.`);
  } else {
    const nuevoProducto = {
      id: Date.now(),
      nombre: nombreInput,
      cantidad: cantidadInput,
      costoUSD: costoInput,
      precioUSD: precioInput
    };
    inventario.push(nuevoProducto);
    alert(`Producto "${nombreInput}" registrado con éxito.`);
  }

  guardarInventario();
  document.getElementById("formProducto").reset();
  renderizarInventario();
}

function editarPrecioUSD(id) {
  const producto = inventario.find(p => Number(p.id) === Number(id));
  if (!producto) return;

  const nuevoPrecio = prompt(`Ingrese el nuevo precio de venta ($ USD) para "${producto.nombre}":`, producto.precioUSD.toFixed(2));

  if (nuevoPrecio !== null) {
    const valorNumerico = parseFloat(nuevoPrecio);
    if (!isNaN(valorNumerico) && valorNumerico >= 0) {
      producto.precioUSD = valorNumerico;
      guardarInventario();
      renderizarInventario();
    } else {
      alert("Por favor ingrese un precio válido.");
    }
  }
}

function eliminarProducto(id) {
  const producto = inventario.find(p => Number(p.id) === Number(id));
  if (!producto) return;

  const confirmacion = confirm(`¿Estás seguro de que deseas eliminar permanentemente el producto "${producto.nombre}" del inventario?`);
  
  if (confirmacion) {
    inventario = inventario.filter(p => Number(p.id) !== Number(id));
    guardarInventario();
    renderizarInventario();
  }
}

function guardarInventario() {
  localStorage.setItem("inventario", JSON.stringify(inventario));
}

function renderizarInventario(lista = inventario) {
  const tbody = document.getElementById("tablaInventario");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (lista.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">No hay productos registrados en inventario.</td></tr>`;
    return;
  }

  lista.forEach(prod => {
    const precioBS = (prod.precioUSD * tasaBCV).toFixed(2);
    tbody.innerHTML += `
      <tr>
        <td style="text-align:center;">
          <button 
            type="button" 
            onclick="eliminarProducto(${prod.id})" 
            title="Eliminar producto"
            style="background:none; border:none; cursor:pointer; font-size:1.2em; padding:2px 5px;"
          >
            🗑️
          </button>
        </td>
        <td><strong>${prod.nombre}</strong></td>
        <td>${prod.cantidad}</td>
        <td>$${prod.costoUSD.toFixed(2)}</td>
        <td>
          $${prod.precioUSD.toFixed(2)}
          <button 
            type="button" 
            onclick="editarPrecioUSD(${prod.id})" 
            title="Editar precio"
            style="background:none; border:none; cursor:pointer; font-size:1em; margin-left:5px;"
          >
            ✏️
          </button>
        </td>
        <td>Bs. ${precioBS}</td>
      </tr>
    `;
  });
}

function filtrarInventario() {
  const texto = document.getElementById("buscadorInventario").value.toLowerCase().trim();
  const filtrados = inventario.filter(prod => prod.nombre.toLowerCase().includes(texto));
  renderizarInventario(filtrados);
}

// --- LÓGICA DE FACTURACIÓN ---

function cargarComboProductos(lista = null) {
  const select = document.getElementById("selectProducto");
  if (!select) return;

  const disponibles = lista || inventario.filter(prod => prod.cantidad > 0);
  select.innerHTML = "";

  if (disponibles.length === 0) {
    select.innerHTML = `<option value="">-- Sin productos disponibles / Sin stock --</option>`;
    return;
  }

  select.innerHTML = `<option value="">-- Seleccione un producto --</option>`;
  disponibles.forEach(prod => {
    select.innerHTML += `<option value="${prod.id}">${prod.nombre} (Disponible: ${prod.cantidad}) - $${prod.precioUSD.toFixed(2)}</option>`;
  });
}

function filtrarComboProductos() {
  const texto = document.getElementById("buscadorFactura").value.toLowerCase().trim();
  const disponibles = inventario.filter(prod => prod.cantidad > 0);
  const filtrados = disponibles.filter(prod => prod.nombre.toLowerCase().includes(texto));
  cargarComboProductos(filtrados);
}

function agregarItemFactura() {
  const select = document.getElementById("selectProducto");
  if (!select || !select.value) { alert("Por favor seleccione un producto."); return; }

  const idProducto = Number(select.value);
  const cantidad = parseInt(document.getElementById("cantidadVenta").value);

  if (isNaN(cantidad) || cantidad <= 0) { alert("Ingrese una cantidad válida mayor a 0."); return; }

  const producto = inventario.find(p => Number(p.id) === idProducto);
  if (!producto) { alert("Producto no encontrado."); return; }

  const itemExistente = itemsFactura.find(item => Number(item.id) === idProducto);
  const cantidadPrevia = itemExistente ? itemExistente.cantidad : 0;

  if (cantidadPrevia + cantidad > producto.cantidad) {
    alert(`Stock insuficiente. Solo quedan ${producto.cantidad - cantidadPrevia} unidades disponibles.`);
    return;
  }

  if (itemExistente) {
    itemExistente.cantidad += cantidad;
  } else {
    itemsFactura.push({
      id: producto.id,
      nombre: producto.nombre,
      precioUSD: producto.precioUSD,
      cantidad: cantidad
    });
  }

  document.getElementById("cantidadVenta").value = 1;
  renderizarFactura();
}

function renderizarFactura() {
  const tbody = document.getElementById("tablaFactura");
  if (!tbody) return;

  tbody.innerHTML = "";
  let totalUSD = 0;

  if (itemsFactura.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">No hay productos agregados a esta factura.</td></tr>`;
    document.getElementById("totalUSD").innerText = "0.00";
    document.getElementById("totalBS").innerText = "0.00";
    return;
  }

  itemsFactura.forEach(item => {
    const subtotalUSD = item.cantidad * item.precioUSD;
    const subtotalBS = subtotalUSD * tasaBCV;
    totalUSD += subtotalUSD;

    tbody.innerHTML += `
      <tr>
        <td>${item.nombre}</td>
        <td>${item.cantidad}</td>
        <td>$${item.precioUSD.toFixed(2)}</td>
        <td>$${subtotalUSD.toFixed(2)}</td>
        <td>Bs. ${subtotalBS.toFixed(2)}</td>
      </tr>
    `;
  });

  document.getElementById("totalUSD").innerText = totalUSD.toFixed(2);
  document.getElementById("totalBS").innerText = (totalUSD * tasaBCV).toFixed(2);
}

// --- LÓGICA DE CLIENTES ---

function guardarOActualizarCliente(nombre, rifCi, direccion, fechaFactura) {
  const index = clientes.findIndex(c => 
    (c.rifCi && c.rifCi.toLowerCase() === rifCi.toLowerCase()) || 
    (c.nombre && c.nombre.toLowerCase() === nombre.toLowerCase())
  );

  if (index !== -1) {
    clientes[index] = { nombre, rifCi, direccion, ultimaCompra: fechaFactura };
  } else {
    clientes.push({ nombre, rifCi, direccion, ultimaCompra: fechaFactura });
  }

  localStorage.setItem("clientes", JSON.stringify(clientes));
}

function editarCliente(index) {
  const cliente = clientes[index];
  if (!cliente) return;

  const nuevoNombre = prompt("Modificar Nombre / Razón Social:", cliente.nombre || "");
  if (nuevoNombre === null) return; 

  const nuevoRifCi = prompt("Modificar RIF / C.I.:", cliente.rifCi || "");
  if (nuevoRifCi === null) return;

  const nuevaDireccion = prompt("Modificar Dirección Fiscal:", cliente.direccion || "");
  if (nuevaDireccion === null) return;

  if (nuevoNombre.trim() && nuevoRifCi.trim() && nuevaDireccion.trim()) {
    clientes[index].nombre = nuevoNombre.trim();
    clientes[index].rifCi = nuevoRifCi.trim();
    clientes[index].direccion = nuevaDireccion.trim();

    localStorage.setItem("clientes", JSON.stringify(clientes));
    renderizarClientes();
    alert("¡Datos del cliente actualizados con éxito!");
  } else {
    alert("Todos los campos son obligatorios.");
  }
}

function renderizarClientes(lista = clientes) {
  const tbody = document.getElementById("tablaClientes");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (lista.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">No hay clientes registrados en la base de datos.</td></tr>`;
    return;
  }

  lista.forEach((c, index) => {
    const indexOriginal = clientes.indexOf(c);
    
    // Compatibilidad con registros antiguos
    const nombre = c.nombre || "Sin nombre";
    const rif = c.rifCi || c.rif || "-";
    const dir = c.direccion || "-";
    const fecha = c.ultimaCompra || c.fecha || "-";

    tbody.innerHTML += `
      <tr>
        <td><strong>${nombre}</strong></td>
        <td>${rif}</td>
        <td>${dir}</td>
        <td>${fecha}</td>
        <td style="text-align:center;">
          <button 
            type="button" 
            onclick="editarCliente(${indexOriginal})" 
            title="Editar cliente"
            style="background:none; border:none; cursor:pointer; font-size:1.1em; padding:2px 5px;"
          >
            ✏️
          </button>
        </td>
      </tr>
    `;
  });
}

function filtrarTablaClientes() {
  const texto = document.getElementById("buscadorCliente").value.toLowerCase().trim();
  const filtrados = clientes.filter(c => {
    const nom = (c.nombre || "").toLowerCase();
    const rif = (c.rifCi || c.rif || "").toLowerCase();
    return nom.includes(texto) || rif.includes(texto);
  });
  renderizarClientes(filtrados);
}

// --- PROCESAR FACTURA Y DESCONTAR STOCK ---

function procesarYDescargarPDF() {
  const fecha = document.getElementById("fechaFactura").value;
  const cliente = document.getElementById("clienteNombre").value.trim();
  const rifCi = document.getElementById("clienteRifCi").value.trim();
  const direccion = document.getElementById("clienteDireccion").value.trim();

  if (!fecha) { alert("Por favor seleccione la Fecha de emisión."); return; }
  if (!cliente) { alert("Escriba el Nombre del cliente."); return; }
  if (!rifCi) { alert("Escriba el RIF o C.I. del cliente."); return; }
  if (!direccion) { alert("Escriba la Dirección fiscal del cliente."); return; }
  if (itemsFactura.length === 0) { alert("Añada al menos un producto a la factura."); return; }

  document.getElementById('pdfFecha').innerText = fecha;
  document.getElementById('pdfCliente').innerText = cliente;
  document.getElementById('pdfRifCi').innerText = rifCi;
  document.getElementById('pdfDireccion').innerText = direccion;
  document.getElementById('pdfNumFactura').innerText = obtenerNumeroFacturaFormateado();

  guardarOActualizarCliente(cliente, rifCi, direccion, fecha);

  window.print();

  itemsFactura.forEach(item => {
    const prodInventario = inventario.find(p => Number(p.id) === Number(item.id));
    if (prodInventario) {
      prodInventario.cantidad -= item.cantidad;
    }
  });

  guardarInventario();

  numeroFactura++;
  localStorage.setItem("numeroFactura", numeroFactura);

  itemsFactura = [];
  document.getElementById("clienteNombre").value = "";
  document.getElementById("clienteRifCi").value = "";
  document.getElementById("clienteDireccion").value = "";
  document.getElementById("pdfCliente").innerText = "-";
  document.getElementById("pdfRifCi").innerText = "-";
  document.getElementById("pdfDireccion").innerText = "-";

  renderizarFactura();
  cargarComboProductos();
  actualizarNumeroFacturaVisor();
}

// --- FUNCIONES SECUNDARIAS ---

function obtenerNumeroFacturaFormateado() {
  return '#' + String(numeroFactura).padStart(4, '0');
}

function actualizarNumeroFacturaVisor() {
  const elNum = document.getElementById("pdfNumFactura");
  if (elNum) elNum.innerText = obtenerNumeroFacturaFormateado();
}

function guardarTasa() {
  const tasaInput = parseFloat(document.getElementById("tasaBCV").value);
  if (tasaInput > 0) {
    tasaBCV = tasaInput;
    localStorage.setItem("tasaBCV", tasaBCV);
    alert("Tasa BCV actualizada correctamente.");
    if (document.getElementById("tablaInventario")) renderizarInventario();
  }
}

function cargarTasa() {
  const elTasa = document.getElementById("tasaBCV");
  if (elTasa) elTasa.value = tasaBCV;
}

function toggleMenu() {
  const navLinks = document.getElementById('navLinks');
  navLinks.classList.toggle('show');
}