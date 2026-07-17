const { query } = require("./db");

/**
 * Calcula qué encargado de felicitación interna está de turno para una fecha dada.
 *
 * Toma mes_referencia y encargado_referencia_id de la tabla de configuración,
 * calcula cuántos meses completos pasaron desde esa referencia hasta la fecha
 * dada, y alterna entre los encargados activos (ordenados por campo `orden`)
 * usando módulo sobre la cantidad total de encargados activos.
 *
 * @param {Date|string} fecha - Fecha para la cual calcular el encargado
 * @returns {Promise<{id: number, nombre: string, telefono: string, orden: number}|null>}
 */
async function calcularEncargadoDeTurno(fecha) {
  const configRes = await query(
    "SELECT mes_referencia, encargado_referencia_id FROM config_rotacion_felicitacion WHERE id = 1"
  );
  if (configRes.rows.length === 0) {
    console.warn("[felicitacion] No hay configuración de rotación de felicitación.");
    return null;
  }

  const { mes_referencia, encargado_referencia_id } = configRes.rows[0];

  const encargadosRes = await query(
    "SELECT id, nombre, telefono, orden FROM encargados_felicitacion_interna WHERE activo = true ORDER BY orden"
  );
  if (encargadosRes.rows.length === 0) {
    console.warn("[felicitacion] No hay encargados de felicitación activos.");
    return null;
  }

  const refIndex = encargadosRes.rows.findIndex(e => e.id === encargado_referencia_id);
  if (refIndex === -1) {
    console.warn("[felicitacion] El encargado de referencia no está en la lista de activos. Devolviendo el primero.");
    return encargadosRes.rows[0];
  }

  const targetDate = typeof fecha === 'string' ? new Date(fecha + 'T00:00:00') : new Date(fecha);
  const refDate = new Date(mes_referencia);

  const diffMonths = (targetDate.getFullYear() - refDate.getFullYear()) * 12
    + (targetDate.getMonth() - refDate.getMonth());

  const total = encargadosRes.rows.length;
  const targetIndex = ((refIndex + diffMonths) % total + total) % total;

  return encargadosRes.rows[targetIndex];
}

/**
 * Retorna todos los encargados de felicitación (para el panel de administración)
 */
async function getAllEncargados() {
  const res = await query(
    "SELECT id, nombre, telefono, orden, activo, created_at FROM encargados_felicitacion_interna ORDER BY orden, id"
  );
  return res.rows;
}

/**
 * Crea un nuevo encargado de felicitación
 */
async function createEncargado({ nombre, telefono, orden }) {
  const res = await query(
    "INSERT INTO encargados_felicitacion_interna (nombre, telefono, orden) VALUES ($1, $2, $3) RETURNING *",
    [nombre, telefono, orden]
  );
  return res.rows[0];
}

/**
 * Actualiza un encargado de felicitación existente
 */
async function updateEncargado(id, { nombre, telefono, orden, activo }) {
  const res = await query(
    `UPDATE encargados_felicitacion_interna SET nombre = $1, telefono = $2, orden = $3, activo = $4
     WHERE id = $5 RETURNING *`,
    [nombre, telefono, orden, activo, id]
  );
  return res.rows[0];
}

/**
 * Desactiva (soft delete) un encargado de felicitación
 */
async function deleteEncargado(id) {
  const res = await query(
    "UPDATE encargados_felicitacion_interna SET activo = false WHERE id = $1 RETURNING *",
    [id]
  );
  return res.rows[0];
}

/**
 * Retorna la configuración de rotación de felicitación
 */
async function getConfigRotacionFelicitacion() {
  const res = await query(
    `SELECT cf.mes_referencia, cf.encargado_referencia_id, e.nombre as encargado_referencia_nombre
     FROM config_rotacion_felicitacion cf
     LEFT JOIN encargados_felicitacion_interna e ON e.id = cf.encargado_referencia_id
     WHERE cf.id = 1`
  );
  return res.rows[0] || null;
}

/**
 * Actualiza la configuración de rotación de felicitación
 */
async function updateConfigRotacionFelicitacion({ mes_referencia, encargado_referencia_id }) {
  await query(
    `UPDATE config_rotacion_felicitacion SET mes_referencia = $1, encargado_referencia_id = $2 WHERE id = 1`,
    [mes_referencia, encargado_referencia_id]
  );
  return getConfigRotacionFelicitacion();
}

module.exports = {
  calcularEncargadoDeTurno,
  getAllEncargados,
  createEncargado,
  updateEncargado,
  deleteEncargado,
  getConfigRotacionFelicitacion,
  updateConfigRotacionFelicitacion,
};
