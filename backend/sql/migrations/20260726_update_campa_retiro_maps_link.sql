-- ── ACTUALIZAR DIRECCION Y UBICACION MAPS PARA EL CAMPA RETIRO GPS ──
UPDATE eventos
SET direccion = 'Centro de Capacitación El Faro, Managua, Nicaragua',
    ubicacion_maps = 'https://www.google.com/maps/search/?api=1&query=12.1002268,-86.2542785'
WHERE nombre LIKE 'Campa Retiro GPS%';
