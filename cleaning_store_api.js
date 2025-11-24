/**
 * @file server.js
 * @description API REST para Gestión de Tienda de Productos de Limpieza
 * @company Cybertech Perú S.A.
 * @standard ISO/IEC 9126, ISO 25000, ISO 9001:2015
 * @version 1.0.0
 * @author Equipo de Desarrollo
 * @date 2025-11-11
 */

const express = require('express');
const app = express();

// Configuración centralizada
const CONFIG = {
  PORT: process.env.PORT || 3000,
  API_VERSION: 'v1',
  MAX_REQUEST_SIZE: '10mb',
  DISCOUNT_THRESHOLD: 100,
  DISCOUNT_RATE: 0.1,
  TAX_RATE: 0.18
};

// Middleware de configuración
app.use(express.json({ limit: CONFIG.MAX_REQUEST_SIZE }));
app.use(express.static('public'));

// Base de datos en memoria (simulación)
const database = {
  productos: [
    { id: 1, nombre: 'Detergente Líquido', precio: 15.50, stock: 100, categoria: 'Lavandería' },
    { id: 2, nombre: 'Cloro', precio: 8.99, stock: 50, categoria: 'Desinfección' },
    { id: 3, nombre: 'Limpiavidrios', precio: 12.00, stock: 75, categoria: 'Limpieza' },
    { id: 4, nombre: 'Desinfectante', precio: 18.50, stock: 30, categoria: 'Desinfección' },
    { id: 5, nombre: 'Suavizante', precio: 14.99, stock: 45, categoria: 'Lavandería' }
  ],
  ventas: []
};

/**
 * Middleware de manejo de errores centralizado
 * Cumple con ISO 9126 - Fiabilidad
 */
const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Error interno del servidor';
  
  // Log para auditoría (ISO 9001:2015 - Trazabilidad)
  logError(err, req);
  
  res.status(statusCode).json({
    error: true,
    message,
    timestamp: new Date().toISOString(),
    path: req.path
  });
};

/**
 * Sistema de logging para auditoría
 * Cumple con ISO 9001:2015 - Documentación de procesos
 */
const logError = (error, request) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    method: request.method,
    path: request.path,
    error: error.message,
    stack: error.stack
  };
  // En producción, esto debería ir a un sistema de logging como Winston
  console.error('[ERROR]', JSON.stringify(logEntry, null, 2));
};

const logInfo = (message, data = {}) => {
  const logEntry = {
    timestamp: new Date().toISOString(),
    level: 'INFO',
    message,
    data
  };
  console.log('[INFO]', JSON.stringify(logEntry, null, 2));
};

/**
 * Validadores de entrada
 * Cumple con ISO 9126 - Funcionalidad (Exactitud)
 */
const validators = {
  isValidId: (id) => {
    const numId = Number(id);
    return Number.isInteger(numId) && numId > 0;
  },
  
  isValidProduct: (producto) => {
    return (
      producto &&
      typeof producto.nombre === 'string' &&
      producto.nombre.trim().length > 0 &&
      typeof producto.precio === 'number' &&
      producto.precio > 0 &&
      typeof producto.stock === 'number' &&
      producto.stock >= 0 &&
      typeof producto.categoria === 'string' &&
      producto.categoria.trim().length > 0
    );
  },
  
  isValidSale: (venta) => {
    return (
      venta &&
      Array.isArray(venta.productos) &&
      venta.productos.length > 0 &&
      venta.productos.every(item => 
        validators.isValidId(item.id) &&
        Number.isInteger(item.cantidad) &&
        item.cantidad > 0
      )
    );
  },
  
  sanitizeString: (str) => {
    if (typeof str !== 'string') return '';
    return str.trim().substring(0, 200);
  }
};

/**
 * Servicios de negocio
 * Cumple con ISO 9126 - Mantenibilidad (Modularidad)
 */
const productService = {
  getAll: (filters = {}) => {
    let result = [...database.productos];
    
    if (filters.categoria) {
      const categoriaLimpia = validators.sanitizeString(filters.categoria);
      result = result.filter(p => p.categoria === categoriaLimpia);
    }
    
    if (filters.precioMin !== undefined) {
      const min = Number(filters.precioMin);
      if (!Number.isNaN(min) && min >= 0) {
        result = result.filter(p => p.precio >= min);
      }
    }
    
    if (filters.precioMax !== undefined) {
      const max = Number(filters.precioMax);
      if (!Number.isNaN(max) && max >= 0) {
        result = result.filter(p => p.precio <= max);
      }
    }
    
    return result;
  },
  
  getById: (id) => {
    if (!validators.isValidId(id)) {
      throw new Error('ID de producto inválido');
    }
    
    const producto = database.productos.find(p => p.id === Number(id));
    if (!producto) {
      const error = new Error('Producto no encontrado');
      error.statusCode = 404;
      throw error;
    }
    
    return producto;
  },
  
  create: (productoData) => {
    if (!validators.isValidProduct(productoData)) {
      const error = new Error('Datos de producto inválidos');
      error.statusCode = 400;
      throw error;
    }
    
    const nuevoProducto = {
      id: database.productos.length > 0 
        ? Math.max(...database.productos.map(p => p.id)) + 1 
        : 1,
      nombre: validators.sanitizeString(productoData.nombre),
      precio: Number(productoData.precio),
      stock: Number(productoData.stock),
      categoria: validators.sanitizeString(productoData.categoria)
    };
    
    database.productos.push(nuevoProducto);
    logInfo('Producto creado', { id: nuevoProducto.id });
    
    return nuevoProducto;
  },
  
  delete: (id) => {
    if (!validators.isValidId(id)) {
      throw new Error('ID de producto inválido');
    }
    
    const index = database.productos.findIndex(p => p.id === Number(id));
    if (index === -1) {
      const error = new Error('Producto no encontrado');
      error.statusCode = 404;
      throw error;
    }
    
    database.productos.splice(index, 1);
    logInfo('Producto eliminado', { id: Number(id) });
    
    return { success: true, message: 'Producto eliminado correctamente' };
  },
  
  updateStock: (id, cantidad) => {
    const producto = productService.getById(id);
    
    if (producto.stock < cantidad) {
      const error = new Error(`Stock insuficiente. Disponible: ${producto.stock}`);
      error.statusCode = 400;
      throw error;
    }
    
    producto.stock -= cantidad;
    return producto;
  }
};

/**
 * Servicio de ventas
 * Cumple con ISO 9126 - Funcionalidad
 */
const saleService = {
  calculateSale: (productosVenta) => {
    let subtotal = 0;
    const detalleProductos = [];
    
    for (const item of productosVenta) {
      const producto = productService.getById(item.id);
      
      if (producto.stock < item.cantidad) {
        const error = new Error(
          `Stock insuficiente para ${producto.nombre}. Disponible: ${producto.stock}`
        );
        error.statusCode = 400;
        throw error;
      }
      
      const precioLinea = producto.precio * item.cantidad;
      subtotal += precioLinea;
      
      detalleProductos.push({
        productoId: producto.id,
        nombre: producto.nombre,
        cantidad: item.cantidad,
        precioUnitario: producto.precio,
        precioTotal: precioLinea
      });
    }
    
    const descuento = subtotal > CONFIG.DISCOUNT_THRESHOLD 
      ? subtotal * CONFIG.DISCOUNT_RATE 
      : 0;
    
    const baseImponible = subtotal - descuento;
    const iva = baseImponible * CONFIG.TAX_RATE;
    const total = baseImponible + iva;
    
    return {
      subtotal: Number(subtotal.toFixed(2)),
      descuento: Number(descuento.toFixed(2)),
      baseImponible: Number(baseImponible.toFixed(2)),
      iva: Number(iva.toFixed(2)),
      total: Number(total.toFixed(2)),
      detalle: detalleProductos
    };
  },
  
  processSale: (ventaData) => {
    if (!validators.isValidSale(ventaData)) {
      const error = new Error('Datos de venta inválidos');
      error.statusCode = 400;
      throw error;
    }
    
    const calculoVenta = saleService.calculateSale(ventaData.productos);
    
    // Actualizar stock
    for (const item of ventaData.productos) {
      productService.updateStock(item.id, item.cantidad);
    }
    
    const venta = {
      id: database.ventas.length + 1,
      fecha: new Date().toISOString(),
      ...calculoVenta
    };
    
    database.ventas.push(venta);
    logInfo('Venta procesada', { ventaId: venta.id, total: venta.total });
    
    return venta;
  },
  
  getStatistics: () => {
    const totalVentas = database.ventas.length;
    const montoTotal = database.ventas.reduce((sum, venta) => sum + venta.total, 0);
    const promedioVenta = totalVentas > 0 ? montoTotal / totalVentas : 0;
    
    return {
      totalVentas,
      montoTotal: Number(montoTotal.toFixed(2)),
      promedioVenta: Number(promedioVenta.toFixed(2)),
      fechaConsulta: new Date().toISOString()
    };
  }
};

/**
 * Controladores de rutas
 * Cumple con ISO 9126 - Mantenibilidad
 */

// GET /api/productos - Obtener todos los productos con filtros opcionales
app.get('/api/productos', (req, res, next) => {
  try {
    const filters = {
      categoria: req.query.categoria,
      precioMin: req.query.precioMin,
      precioMax: req.query.precioMax
    };
    
    const productos = productService.getAll(filters);
    res.json({
      success: true,
      count: productos.length,
      data: productos
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/productos/:id - Obtener un producto específico
app.get('/api/productos/:id', (req, res, next) => {
  try {
    const producto = productService.getById(req.params.id);
    res.json({
      success: true,
      data: producto
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/productos - Crear nuevo producto
app.post('/api/productos', (req, res, next) => {
  try {
    const nuevoProducto = productService.create(req.body);
    res.status(201).json({
      success: true,
      message: 'Producto creado correctamente',
      data: nuevoProducto
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/productos/:id - Eliminar producto
app.delete('/api/productos/:id', (req, res, next) => {
  try {
    const result = productService.delete(req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// POST /api/ventas - Procesar una venta
app.post('/api/ventas', (req, res, next) => {
  try {
    const venta = saleService.processSale(req.body);
    res.status(201).json({
      success: true,
      message: 'Venta procesada correctamente',
      data: venta
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/ventas - Obtener historial de ventas
app.get('/api/ventas', (req, res, next) => {
  try {
    res.json({
      success: true,
      count: database.ventas.length,
      data: database.ventas
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/estadisticas - Obtener estadísticas de ventas
app.get('/api/estadisticas', (req, res, next) => {
  try {
    const estadisticas = saleService.getStatistics();
    res.json({
      success: true,
      data: estadisticas
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/health - Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    version: CONFIG.API_VERSION,
    uptime: process.uptime()
  });
});

// Middleware de manejo de errores (debe ir al final)
app.use(errorHandler);

// Manejo de rutas no encontradas
app.use((req, res) => {
  res.status(404).json({
    error: true,
    message: 'Ruta no encontrada',
    path: req.path
  });
});

// Inicio del servidor
const server = app.listen(CONFIG.PORT, () => {
  logInfo('Servidor iniciado', { 
    port: CONFIG.PORT, 
    version: CONFIG.API_VERSION,
    environment: process.env.NODE_ENV || 'development'
  });
});

// Manejo de cierre graceful
process.on('SIGTERM', () => {
  logInfo('SIGTERM recibido. Cerrando servidor...');
  server.close(() => {
    logInfo('Servidor cerrado correctamente');
    process.exit(0);
  });
});

module.exports = app;