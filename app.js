// --- VARIABLES GLOBALES Y ESTADOS DE SESIÓN ---
let inventario = [];
let clientes = [];
let tasaBCV = parseFloat(localStorage.getItem("tasaBCV")) || 36.50;
let numeroFactura = parseInt(localStorage.getItem("numeroFactura")) || 1;
let itemsFactura = [];

// --- INICIALIZACIÓN Y ESCUCHADORES EN TIEMPO REAL (FIREBASE) ---

function iniciarSincronizacionFirebase() {
  // Esperar a que el script tipo módulo de los HTML haya cargado window.db
  if (!window.db || !window.fs) {
    setTimeout(iniciarSincronizacionFirebase, 300);
    return;
  }

  // 1. Escuchador activo de Inventario
  window.fs.onSnapshot(window.fs.collection(window.db, "inventario"), (snapshot) => {
    inventario = [];
    snapshot.forEach((doc) => {
      inventario.push({ idFirebase: doc.id, ...doc.data() });
    });

    // Renderizar vistas según la página abierta
    if (document.getElementById("tablaInventario")) renderizarInventario();
    if (document.getElementById("selectProducto")) cargarComboProductos();
  });

  // 2. Escuchador activo de Clientes
  window.fs.onSnapshot(window.fs.collection(window.db, "clientes"), (snapshot) => {
    clientes = [];
    snapshot.forEach((doc) => {
      clientes.push({ idFirebase: doc.id, ...doc.data() });
    });

    if (document.getElementById("tablaClientes")) renderizarClientes();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  cargarTasa();
  actualizarNumeroFacturaVisor();

  // Asignar fecha de hoy por defecto al emitir factura
  const campoFecha = document.getElementById("fechaFactura");
  if (campoFecha) {
    campoFecha.value = new Date().toISOString().split('T')[0];
  }

  iniciarSincronizacionFirebase();
});

// --- LÓGICA DE INVENTARIO EN FIREBASE ---

async function agregarProducto() {
  const nombreInput = document.getElementById("nombre").value.trim();
  const cantidadInput = parseInt(document.getElementById("cantidad").value);
  const costoInput = parseFloat(document.getElementById("costoUSD").value);
  const precioInput = parseFloat(document.getElementById("precioUSD").value);

  if (!nombreInput || isNaN(cantidadInput) || isNaN(costoInput) || isNaN(precioInput)) {
    alert("Por favor completa todos los campos con datos válidos.");
    return;
  }

  const nuevoProducto = {
    nombre: nombreInput,
    cantidad: cantidadInput,
    costoUSD: costoInput,
    precioUSD: precioInput,
    id: Date.now()
  };

  try {
    await window.fs.addDoc(window.fs.collection(window.db, "inventario"), nuevoProducto);
    alert(`Producto "${nombreInput}" guardado y sincronizado con éxito.`);
    document.getElementById("formProducto").reset();
  } catch (error) {
    console.error("Error al guardar producto:", error);
    alert("Hubo un problema de conexión al guardar el producto.");
  }
}

function renderizarInventario(lista = inventario) {
  const tbody = document.getElementById("tablaInventario");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (lista.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">No hay productos registrados en inventario.</td></tr>`;
    return;
  }

  lista.forEach(prod => {
    const precioBS = (prod.precioUSD * tasaBCV).toFixed(2);
    tbody.innerHTML += `
      <tr>
        <td><strong>${prod.nombre}</strong></td>
        <td>${prod.cantidad}</td>
        <td>$${prod.costoUSD.toFixed(2)}</td>
        <td>$${prod.precioUSD.toFixed(2)}</td>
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
      idFirebase: producto.idFirebase,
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

// --- LÓGICA DE CLIENTES EN FIREBASE ---

async function guardarOActualizarCliente(nombre, rifCi, direccion, fechaFactura) {
  const clienteExistente = clientes.find(c => 
    c.rifCi.toLowerCase() === rifCi.toLowerCase() || 
    c.nombre.toLowerCase() === nombre.toLowerCase()
  );

  try {
    if (clienteExistente) {
      const docRef = window.fs.doc(window.db, "clientes", clienteExistente.idFirebase);
      await window.fs.updateDoc(docRef, {
        nombre: nombre,
        rifCi: rifCi,
        direccion: direccion,
        ultimaCompra: fechaFactura
      });
    } else {
      await window.fs.addDoc(window.fs.collection(window.db, "clientes"), {
        nombre: nombre,
        rifCi: rifCi,
        direccion: direccion,
        ultimaCompra: fechaFactura
      });
    }
  } catch (error) {
    console.error("Error guardando cliente en la nube:", error);
  }
}

function renderizarClientes(lista = clientes) {
  const tbody = document.getElementById("tablaClientes");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (lista.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;">No hay clientes registrados en la base de datos.</td></tr>`;
    return;
  }

  lista.forEach(c => {
    tbody.innerHTML += `
      <tr>
        <td><strong>${c.nombre}</strong></td>
        <td>${c.rifCi}</td>
        <td>${c.direccion}</td>
        <td>${c.ultimaCompra || '-'}</td>
      </tr>
    `;
  });
}

function filtrarTablaClientes() {
  const texto = document.getElementById("buscadorCliente").value.toLowerCase().trim();
  const filtrados = clientes.filter(c => 
    c.nombre.toLowerCase().includes(texto) || 
    c.rifCi.toLowerCase().includes(texto)
  );
  renderizarClientes(filtrados);
}

// --- PROCESAR FACTURA, DESCONTAR STOCK Y REGISTRAR EN NUBE ---

async function procesarYDescargarPDF() {
  const fecha = document.getElementById("fechaFactura").value;
  const cliente = document.getElementById("clienteNombre").value.trim();
  const rifCi = document.getElementById("clienteRifCi").value.trim();
  const direccion = document.getElementById("clienteDireccion").value.trim();

  if (!fecha) { alert("Por favor seleccione la Fecha de emisión."); return; }
  if (!cliente) { alert("Escriba el Nombre del cliente."); return; }
  if (!rifCi) { alert("Escriba el RIF o C.I. del cliente."); return; }
  if (!direccion) { alert("Escriba la Dirección fiscal del cliente."); return; }
  if (itemsFactura.length === 0) { alert("Añada al menos un producto a la factura."); return; }

  // 1. Reflejar datos ingresados en la plantilla imprimible
  document.getElementById('pdfFecha').innerText = fecha;
  document.getElementById('pdfCliente').innerText = cliente;
  document.getElementById('pdfRifCi').innerText = rifCi;
  document.getElementById('pdfDireccion').innerText = direccion;
  document.getElementById('pdfNumFactura').innerText = obtenerNumeroFacturaFormateado();

  // 2. Registrar/Actualizar datos del cliente en Firebase
  await guardarOActualizarCliente(cliente, rifCi, direccion, fecha);

  // 3. Abrir cuadro de impresión / guardar PDF
  window.print();

  // 4. Descontar Stock en tiempo real en la Nube
  for (const item of itemsFactura) {
    const prodInventario = inventario.find(p => Number(p.id) === Number(item.id));
    if (prodInventario) {
      const nuevoStock = prodInventario.cantidad - item.cantidad;
      const docRef = window.fs.doc(window.db, "inventario", prodInventario.idFirebase);
      await window.fs.updateDoc(docRef, { cantidad: nuevoStock });
    }
  }

  // Incrementar correlativo de factura
  numeroFactura++;
  localStorage.setItem("numeroFactura", numeroFactura);

  // Limpiar campos del formulario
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