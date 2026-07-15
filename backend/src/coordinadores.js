const { query } = require("./db");

const GRUPOS = ['A', 'B', 'C', 'D'];

/**
 * Obtiene el inicio de semana (lunes) de una fecha dada
 */
function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Calcula qué grupo (A/B/C/D) está de turno para una fecha dada.
 *
 * Toma la fecha_referencia y grupo_referencia de la tabla de configuración,
 * calcula cuántas semanas completas pasaron desde esa referencia hasta la
 * fecha dada (usando lunes como inicio de semana), y aplica módulo 4.
 *
 * @param {Date|string} fecha - Fecha para la cual calcular el grupo
 * @returns {Promise<string>} - Letra del grupo ('A','B','C','D')
 */
async function calcularGrupoDeTurno(fecha) {
  const configRes = await query("SELECT fecha_referencia, grupo_referencia FROM config_rotacion_coordinadores WHERE id = 1");
  if (configRes.rows.length === 0) {
    console.warn("[coordinadores] No hay configuración de rotación. Usando grupo A por defecto.");
    return 'A';
  }

  const { fecha_referencia, grupo_referencia } = configRes.rows[0];
  const targetDate = typeof fecha === 'string' ? new Date(fecha + 'T00:00:00') : new Date(fecha);

  const refMonday = getMonday(fecha_referencia);
  const targetMonday = getMonday(targetDate);

  const diffMs = targetMonday.getTime() - refMonday.getTime();
  const diffWeeks = Math.round(diffMs / (7 * 86400000));

  const refIndex = GRUPOS.indexOf(grupo_referencia);
  const targetIndex = ((refIndex + diffWeeks) % 4 + 4) % 4;

  return GRUPOS[targetIndex];
}

/**
 * Retorna todos los coordinadores activos de un grupo específico
 */
async function getCoordinadoresByGrupo(grupo) {
  const res = await query(
    "SELECT id, nombre, telefono FROM coordinadores WHERE grupo = $1 AND activo = true ORDER BY id",
    [grupo]
  );
  return res.rows;
}

/**
 * Retorna todos los coordinadores (para el panel de administración)
 */
async function getAllCoordinadores() {
  const res = await query(
    "SELECT id, nombre, telefono, grupo, activo, created_at FROM coordinadores ORDER BY grupo, id"
  );
  return res.rows;
}

/**
 * Crea un nuevo coordinador
 */
async function createCoordinador({ nombre, telefono, grupo }) {
  const res = await query(
    "INSERT INTO coordinadores (nombre, telefono, grupo) VALUES ($1, $2, $3) RETURNING *",
    [nombre, telefono, grupo]
  );
  return res.rows[0];
}

/**
 * Actualiza un coordinador existente
 */
async function updateCoordinador(id, { nombre, telefono, grupo, activo }) {
  const res = await query(
    `UPDATE coordinadores SET nombre = $1, telefono = $2, grupo = $3, activo = $4
     WHERE id = $5 RETURNING *`,
    [nombre, telefono, grupo, activo, id]
  );
  return res.rows[0];
}

/**
 * Desactiva (soft delete) un coordinador
 */
async function deleteCoordinador(id) {
  const res = await query(
    "UPDATE coordinadores SET activo = false WHERE id = $1 RETURNING *",
    [id]
  );
  return res.rows[0];
}

/**
 * Retorna la configuración de rotación actual
 */
async function getConfigRotacion() {
  const res = await query("SELECT fecha_referencia, grupo_referencia FROM config_rotacion_coordinadores WHERE id = 1");
  return res.rows[0] || { fecha_referencia: null, grupo_referencia: null };
}

/**
 * Actualiza la fecha/grupo de referencia de rotación
 */
async function updateConfigRotacion({ fecha_referencia, grupo_referencia }) {
  await query(
    `UPDATE config_rotacion_coordinadores SET fecha_referencia = $1, grupo_referencia = $2 WHERE id = 1`,
    [fecha_referencia, grupo_referencia]
  );
  return { fecha_referencia, grupo_referencia };
}

module.exports = {
  calcularGrupoDeTurno,
  getCoordinadoresByGrupo,
  getAllCoordinadores,
  createCoordinador,
  updateCoordinador,
  deleteCoordinador,
  getConfigRotacion,
  updateConfigRotacion,
};