const fs = require("fs");
const { pool } = require("./config/db");
const { isPasswordHashed, createPasswordHash } = require("./auth");
const {
  seedUsers,
  seedMaestros,
  seedNinos,
  seedAttendances,
} = require("./seed");


const path = require("path");
const { buildPagination, paginate } = require("./middleware/pagination");

const SCHEMA_PATH = path.join(__dirname, "../sql/schema.sql");

async function query(text, params = []) {
  return pool.query(text, params);
}

function mapUser(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    email: row.email,
    fechaCumpleanos: row.fecha_cumpleanos,
    role: row.role,
    estado: row.estado,
    maestroId: row.maestro_id,
    aula: row.aula,
    grupoTrabajo: row.grupo_trabajo,
    creadoEn: row.creado_en,
  };
}

function mapMaestro(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    telefono: row.telefono,
    email: row.email,
    fechaCumpleanos: row.fecha_cumpleanos,
    genero: row.genero,
    fotoUrl: row.foto_url,
    grupo: row.grupo,
    grupoTrabajo: row.grupo_trabajo,
    grupoRotacion: row.grupo_rotacion || null,
    turno: row.turno,
    estado: row.estado,
    esCoordinadorNinos: row.es_coordinador_ninos || false,
    creadoEn: row.creado_en,
  };
}

function mapNino(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    edad: Number(row.edad),
    fechaNacimiento: row.fecha_nacimiento,
    genero: row.genero,
    fotoUrl: row.foto_url,
    grupo: row.grupo,
    grupoTrabajo: row.grupo_trabajo,
    servicioId: row.servicio_id,
    servicioNombre: row.servicio_nombre || null,
    turno: row.turno,
    responsable: row.responsable,
    telefonoResponsable: row.telefono_responsable,
    estado: row.estado,
    creadoEn: row.creado_en,
  };
}

function mapStaff(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    telefono: row.telefono,
    email: row.email,
    fechaCumpleanos: row.fecha_cumpleanos,
    genero: row.genero,
    cargo: row.cargo,
    grupo: row.grupo,
    grupoRotacion: row.grupo_rotacion || null,
    fotoUrl: row.foto_url || null,
    estado: row.estado,
    creadoEn: row.creado_en,
  };
}

function mapAttendance(row) {
  return {
    id: row.id,
    fecha: row.fecha,
    turno: row.turno,
    grupoTrabajo: row.grupo_trabajo,
    servicioId: row.servicio_id,
    ninoId: row.nino_id,
    ninoNombre: row.nino_nombre,
    grupo: row.grupo,
    maestroId: row.maestro_id,
    maestroNombre: row.maestro_nombre,
    presente: row.presente,
    maestroPresente: row.maestro_presente,
    justificacion: row.justificacion,
    registradoPor: row.registrado_por,
    creadoEn: row.creado_en,
    cerrada: row.cerrada,
    cerradaPor: row.cerrada_por,
    cerradaEn: row.cerrada_en,
    reabiertaManualmente: row.reabierta_manualmente,
  };
}

function mapTeacherAttendance(row) {
  return {
    id: row.id,
    fecha: row.fecha,
    turno: row.turno,
    grupoTrabajo: row.grupo_trabajo,
    servicioId: row.servicio_id,
    maestroId: row.maestro_id,
    maestroNombre: row.maestro_nombre,
    grupo: row.grupo,
    presente: row.presente,
    justificacion: row.justificacion,
    registradoPor: row.registrado_por,
    creadoEn: row.creado_en,
    cerrada: row.cerrada,
    cerradaPor: row.cerrada_por,
    cerradaEn: row.cerrada_en,
    reabiertaManualmente: row.reabierta_manualmente,
  };
}

function mapServicio(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    diaSemana: row.dia_semana,
    hora: typeof row.hora === "string" ? row.hora.slice(0, 5) : row.hora,
    tipo: row.tipo,
    fechaEspecial: row.fecha_especial,
    duracionMinutos: row.duracion_minutos,
    cierreAutomatico: row.cierre_automatico,
    estado: row.estado,
    creadoEn: row.creado_en,
    actualizadoEn: row.actualizado_en,
  };
}

function mapEvento(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    descripcion: row.descripcion,
    fecha: row.fecha instanceof Date ? row.fecha.toISOString().split('T')[0] : row.fecha,
    lugar: row.lugar,
    edadMinima: row.edad_minima,
    edadMaxima: row.edad_maxima,
    cuposLimite: row.cupos_limite,
    inversion: row.inversion,
    moneda: row.moneda,
    estado: row.estado,
    creadoEn: row.creado_en,
    horaInicio: row.hora_inicio,
    horaFin: row.hora_fin,
    direccion: row.direccion,
    ubicacionMaps: row.ubicacion_maps,
  };
}

function mapInscripcion(row) {
  return {
    id: row.id,
    eventoId: row.evento_id,
    ninoId: row.nino_id,
    nombreNino: row.nombre_nino,
    edad: row.edad,
    grupo: row.grupo,
    responsable: row.responsable,
    telefonoResponsable: row.telefono_responsable,
    telefonoAlternativo: row.telefono_alternativo,
    estadoPago: row.estado_pago,
    montoPagado: row.monto_pagado,
    asistio: row.asistio,
    asistioAt: row.asistio_at || null,
    notas: row.notas,
    creadoEn: row.creado_en,
    autorizacionFirmada: row.autorizacion_firmada,
    firmaImagen: row.firma_imagen,
    firmaFecha: row.firma_fecha,
    autorizacionFisica: row.autorizacion_fisica,
    parentescoResponsable: row.parentesco_responsable,
    parentescoOtroDetalle: row.parentesco_otro_detalle,
    qrToken: row.qr_token,
    retirado: row.retirado || false,
    retiradoAt: row.retirado_at || null,
    padeceEnfermedad: row.padece_enfermedad || false,
    enfermedadDetalle: row.enfermedad_detalle || null,
    presentaAlergias: row.presenta_alergias || false,
    alergiasDetalle: row.alergias_detalle || null,
    tomaMedicamento: row.toma_medicamento || false,
    medicamentoDetalle: row.medicamento_detalle || null,
  };
}

async function initializeDatabase() {
  const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
  try {
    await query(schemaSql);
    await seedDatabase();
  } catch (error) {
    console.error("Error initializing database:", error);
    throw error;
  }
}

async function seedDatabase() {
  const usersCount = await query("SELECT COUNT(*)::int AS total FROM users");
  if (usersCount.rows[0].total === 0) {
    for (const user of seedUsers) {
      await query(
        "INSERT INTO users (nombre, email, password, fecha_cumpleanos, role, estado) VALUES ($1, $2, $3, $4, $5, $6)",
        [user.nombre, user.email, user.passwordHash, user.fechaCumpleanos || null, user.role, user.estado],
      );
    }
  }

  await migrateLegacyPasswords();

  const rolePermsCount = await query("SELECT COUNT(*)::int AS total FROM role_permissions");
  if (rolePermsCount.rows[0].total === 0) {
    const { defaultPermissions } = require("./permissions_defaults");
    for (const [role, data] of Object.entries(defaultPermissions)) {
      await query(
        "INSERT INTO role_permissions (role, access_level, permissions) VALUES ($1, $2, $3)",
        [role, data.accessLevel, JSON.stringify(data.permissions)],
      );
    }
  } else {
    // Migration: ensure digitador and maestro roles have chats.view and chats.send_message
    await query(
      `UPDATE role_permissions
       SET permissions = permissions || '["chats.view", "chats.send_message"]'::jsonb
       WHERE role IN ('digitador', 'maestro')
       AND NOT (permissions @> '["chats.view"]'::jsonb)`
    );
    // Migration: ensure admin, supervisor, and digitador have ninos.buscar
    await query(
      `UPDATE role_permissions
       SET permissions = permissions || '["ninos.buscar"]'::jsonb
       WHERE role IN ('admin', 'supervisor', 'digitador')
       AND NOT (permissions @> '["ninos.buscar"]'::jsonb)`
    );
  }

  const maestrosCount = await query("SELECT COUNT(*)::int AS total FROM maestros");
  if (maestrosCount.rows[0].total === 0) {
    for (const maestro of seedMaestros) {
      await query(
        "INSERT INTO maestros (nombre, telefono, email, fecha_cumpleanos, grupo, grupo_trabajo, turno, estado) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [
          maestro.nombre,
          maestro.telefono,
          maestro.email,
          maestro.fechaCumpleanos,
          maestro.grupo || null,
          maestro.turno, // Migrate turno to grupo_trabajo in seed
          maestro.turno,
          maestro.estado,
        ],
      );
    }
  }

  const ninosCount = await query("SELECT COUNT(*)::int AS total FROM ninos");
  if (ninosCount.rows[0].total === 0) {
    for (const nino of seedNinos) {
      await query(
        `INSERT INTO ninos (
          nombre,
          fecha_nacimiento,
          grupo,
          grupo_trabajo,
          turno,
          responsable,
          telefono_responsable,
          estado
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          nino.nombre,
          nino.fechaNacimiento,
          nino.grupo,
          nino.turno, // Migrate turno to grupo_trabajo in seed
          nino.turno,
          nino.responsable,
          nino.telefonoResponsable,
          nino.estado,
        ],
      );
    }
  }

  const attendanceCount = await query("SELECT COUNT(*)::int AS total FROM asistencias");
  if (attendanceCount.rows[0].total === 0) {
    for (const attendance of seedAttendances) {
      const ninoResult = await query("SELECT id FROM ninos WHERE nombre = $1 LIMIT 1", [attendance.ninoNombre]);
      const maestroResult = await query("SELECT id FROM maestros WHERE email = $1 LIMIT 1", [attendance.maestroEmail]);

      if (ninoResult.rows.length === 0) {
        continue;
      }

      await query(
        `INSERT INTO asistencias (
          fecha,
          turno,
          grupo_trabajo,
          nino_id,
          maestro_id,
          presente,
          maestro_presente,
          registrado_por
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          attendance.fecha,
          attendance.turno,
          attendance.turno,
          ninoResult.rows[0].id,
          maestroResult.rows[0]?.id || null,
          attendance.presente,
          attendance.maestroPresente,
          attendance.registradoPor,
        ],
      );
    }
  }
}

async function getUsers(params = {}) {
  const { limit, offset, page } = buildPagination(params);
  const conditions = [];
  const values = [];
  let idx = 1;

  if (params.estado) {
    conditions.push(`u.estado = $${idx++}`);
    values.push(params.estado);
  }
  if (params.search) {
    conditions.push(`(u.nombre ILIKE $${idx} OR u.email ILIKE $${idx})`);
    values.push(`%${params.search}%`);
    idx += 1;
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const countResult = await query(`SELECT COUNT(*)::int AS total FROM users u ${where}`, values);
  const total = countResult.rows[0].total;

  const result = await query(
    `SELECT u.id, u.nombre, u.email, u.fecha_cumpleanos, u.role, u.estado, u.maestro_id, u.creado_en,
            m.grupo as aula, m.grupo_trabajo
     FROM users u
     LEFT JOIN maestros m ON m.id = u.maestro_id
     ${where}
     ORDER BY u.nombre ASC LIMIT $${idx++} OFFSET $${idx++}`,
    [...values, limit, offset],
  );
  return paginate(result.rows.map(mapUser), page, limit, total);
}

async function getUserById(id) {
  const result = await query(
    `SELECT u.id, u.nombre, u.email, u.fecha_cumpleanos, u.role, u.estado, u.maestro_id, u.creado_en,
            m.grupo as aula, m.grupo_trabajo
     FROM users u
     LEFT JOIN maestros m ON m.id = u.maestro_id
     WHERE u.id = $1`,
    [id],
  );
  return result.rows[0] ? mapUser(result.rows[0]) : null;
}

async function findUserByEmail(email) {
  const result = await query(
    `SELECT u.id, u.nombre, u.email, u.password, u.fecha_cumpleanos, u.role, u.estado, u.maestro_id, u.creado_en,
            m.grupo as aula, m.grupo_trabajo
     FROM users u
     LEFT JOIN maestros m ON m.id = u.maestro_id
     WHERE u.email = $1 LIMIT 1`,
    [email],
  );
  return result.rows[0] || null;
}

async function createUser(payload) {
  const result = await query(
    `INSERT INTO users (nombre, email, password, fecha_cumpleanos, role, estado, maestro_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, nombre, email, fecha_cumpleanos, role, estado, maestro_id, creado_en`,
    [
      payload.nombre,
      payload.email,
      createPasswordHash(payload.password),
      payload.fechaCumpleanos || null,
      payload.role,
      payload.estado || "activo",
      payload.maestroId || null,
    ],
  );
  return result.rows[0] ? getUserById(result.rows[0].id) : null;
}

async function updateUser(id, payload) {
  const current = await findUserByEmail(payload.email);
  const passwordResult = await query("SELECT password FROM users WHERE id = $1", [id]);
  const password = payload.password
    ? createPasswordHash(payload.password)
    : passwordResult.rows[0]?.password || "";

  if (current && current.id !== id) {
    const error = new Error("Ya existe un usuario con ese correo.");
    error.code = "23505";
    throw error;
  }

  const result = await query(
    `UPDATE users
     SET nombre = $1,
         email = $2,
         password = $3,
         fecha_cumpleanos = $4,
         role = $5,
         estado = $6,
         maestro_id = $7
     WHERE id = $8
     RETURNING id, nombre, email, fecha_cumpleanos, role, estado, maestro_id, creado_en`,
    [
      payload.nombre,
      payload.email,
      password,
      payload.fechaCumpleanos || null,
      payload.role,
      payload.estado || "activo",
      payload.maestroId || null,
      id,
    ],
  );
  return result.rows[0] ? getUserById(result.rows[0].id) : null;
}

async function deleteUser(id) {
  const result = await query("DELETE FROM users WHERE id = $1", [id]);
  return result.rowCount > 0;
}

async function updateUserPassword(id, passwordHash) {
  await query("UPDATE users SET password = $1 WHERE id = $2", [passwordHash, id]);
}

async function findUserById(id) {
  const result = await query(
    `SELECT u.id, u.nombre, u.email, u.fecha_cumpleanos, u.role, u.estado, u.maestro_id, u.creado_en,
            m.grupo as aula, m.grupo_trabajo
     FROM users u
     LEFT JOIN maestros m ON m.id = u.maestro_id
     WHERE u.id = $1 LIMIT 1`,
    [id],
  );
  return result.rows[0] ? mapUser(result.rows[0]) : null;
}

async function migrateLegacyPasswords() {
  const result = await query("SELECT id, password FROM users");

  for (const row of result.rows) {
    if (row.password && !isPasswordHashed(row.password)) {
      await updateUserPassword(row.id, createPasswordHash(row.password));
    }
  }
}

async function listMaestros(filters = {}) {
  const conditions = [];
  const params = [];
  let index = 1;

  if (filters.estado) {
    conditions.push(`estado = $${index++}`);
    params.push(filters.estado);
  }

  if (filters.turno) {
    conditions.push(`grupo_trabajo = $${index++}`);
    params.push(filters.turno);
  }

  if (filters.grupo_trabajo) {
    conditions.push(`grupo_trabajo = $${index++}`);
    params.push(filters.grupo_trabajo);
  }

  if (filters.grupo) {
    conditions.push(`grupo = $${index++}`);
    params.push(filters.grupo);
  }

  if (filters.grupo_rotacion) {
    conditions.push(`grupo_rotacion = $${index++}`);
    params.push(filters.grupo_rotacion);
  }

  if (filters.search) {
    conditions.push(`(nombre ILIKE $${index} OR email ILIKE $${index} OR telefono ILIKE $${index})`);
    params.push(`%${filters.search}%`);
    index += 1;
  }

  // Si un maestro no tiene grupo_trabajo asignado, no mostrarlo en el filtro por grupo
  if (filters.turno || filters.grupo_trabajo) {
    conditions.push(`grupo_trabajo IS NOT NULL`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { limit, offset, page } = buildPagination(filters);
  const countResult = await query(
    `SELECT COUNT(DISTINCT id)::int AS total FROM maestros ${whereClause}`,
    params,
  );
  const total = countResult.rows[0].total;

  const result = await query(
    `SELECT id, nombre, telefono, email, fecha_cumpleanos, genero, foto_url, grupo, grupo_trabajo, grupo_rotacion, turno, estado, creado_en
     FROM maestros
     ${whereClause}
     ORDER BY nombre ASC LIMIT $${index++} OFFSET $${index++}`,
    [...params, limit, offset],
  );

  return paginate(result.rows.map(mapMaestro), page, limit, total);
}

async function getMaestroById(id) {
  const result = await query(
    "SELECT id, nombre, telefono, email, fecha_cumpleanos, genero, foto_url, grupo, grupo_trabajo, grupo_rotacion, turno, estado, creado_en FROM maestros WHERE id = $1",
    [id],
  );
  return result.rows[0] ? mapMaestro(result.rows[0]) : null;
}

async function createMaestro(payload) {
  const result = await query(
    `INSERT INTO maestros (nombre, telefono, email, fecha_cumpleanos, genero, foto_url, grupo, grupo_trabajo, grupo_rotacion, turno, estado, es_coordinador_ninos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id, nombre, telefono, email, fecha_cumpleanos, genero, foto_url, grupo, grupo_trabajo, grupo_rotacion, turno, estado, es_coordinador_ninos, creado_en`,
    [
      payload.nombre,
      payload.telefono || "",
      payload.email || null,
      payload.fechaCumpleanos || null,
      payload.genero || null,
      payload.fotoUrl || null,
      payload.grupo || null,
      payload.grupoTrabajo || payload.turno,
      payload.grupoRotacion || null,
      payload.turno,
      payload.estado || "activo",
      Boolean(payload.esCoordinadorNinos),
    ],
  );
  return mapMaestro(result.rows[0]);
}

async function updateMaestro(id, payload) {
  const result = await query(
    `UPDATE maestros
     SET nombre = $1, telefono = $2, email = $3, fecha_cumpleanos = $4, genero = $5, foto_url = $6, grupo = $7, grupo_trabajo = $8, grupo_rotacion = $9, turno = $10, estado = $11, es_coordinador_ninos = $12
     WHERE id = $13
     RETURNING id, nombre, telefono, email, fecha_cumpleanos, genero, foto_url, grupo, grupo_trabajo, grupo_rotacion, turno, estado, es_coordinador_ninos, creado_en`,
    [
      payload.nombre,
      payload.telefono || "",
      payload.email || null,
      payload.fechaCumpleanos || null,
      payload.genero || null,
      payload.fotoUrl || null,
      payload.grupo || null,
      payload.grupoTrabajo || payload.turno,
      payload.grupoRotacion || null,
      payload.turno,
      payload.estado || "activo",
      Boolean(payload.esCoordinadorNinos),
      id,
    ],
  );
  return result.rows[0] ? mapMaestro(result.rows[0]) : null;
}

async function deleteMaestro(id) {
  const result = await query("DELETE FROM maestros WHERE id = $1", [id]);
  return result.rowCount > 0;
}

async function listServicios(filters = {}) {
  const conditions = [];
  const params = [];
  let index = 1;

  if (filters.estado) {
    conditions.push(`estado = $${index++}`);
    params.push(filters.estado);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await query(
    `SELECT id, nombre, dia_semana, hora::text, tipo, fecha_especial, duracion_minutos, cierre_automatico, estado, creado_en, actualizado_en
     FROM servicios
     ${whereClause}
     ORDER BY
       CASE dia_semana
         WHEN 'domingo' THEN 1
         WHEN 'lunes' THEN 2
         WHEN 'martes' THEN 3
         WHEN 'miercoles' THEN 4
         WHEN 'jueves' THEN 5
         WHEN 'viernes' THEN 6
         WHEN 'sabado' THEN 7
         ELSE 8
       END,
       hora ASC,
       nombre ASC`,
    params,
  );

  return result.rows.map(mapServicio);
}

async function getServicioById(id) {
  const result = await query(
    `SELECT id, nombre, dia_semana, hora::text, tipo, fecha_especial, duracion_minutos, cierre_automatico, estado, creado_en, actualizado_en
     FROM servicios
     WHERE id = $1`,
    [id],
  );

  return result.rows[0] ? mapServicio(result.rows[0]) : null;
}

async function createServicio(payload) {
  const result = await query(
    `INSERT INTO servicios (nombre, dia_semana, hora, tipo, fecha_especial, duracion_minutos, cierre_automatico, estado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, nombre, dia_semana, hora::text, tipo, fecha_especial, duracion_minutos, cierre_automatico, estado, creado_en, actualizado_en`,
    [
      payload.nombre,
      payload.diaSemana,
      payload.hora,
      payload.tipo,
      payload.tipo === "especial" ? payload.fechaEspecial : null,
      payload.duracionMinutos || 90,
      payload.cierreAutomatico !== undefined ? !!payload.cierreAutomatico : true,
      payload.estado || "activo",
    ],
  );

  return mapServicio(result.rows[0]);
}

async function updateServicio(id, payload) {
  const current = await getServicioById(id);
  const cierreAutomatico = payload.cierreAutomatico !== undefined ? !!payload.cierreAutomatico : (current ? !!current.cierreAutomatico : true);
  const duracionMinutos = payload.duracionMinutos !== undefined ? Number(payload.duracionMinutos) : (current ? Number(current.duracionMinutos) : 90);

  const result = await query(
    `UPDATE servicios
     SET nombre = $1,
         dia_semana = $2,
         hora = $3,
         tipo = $4,
         fecha_especial = $5,
         duracion_minutos = $6,
         cierre_automatico = $7,
         estado = $8,
         actualizado_en = NOW()
     WHERE id = $9
     RETURNING id, nombre, dia_semana, hora::text, tipo, fecha_especial, duracion_minutos, cierre_automatico, estado, creado_en, actualizado_en`,
    [
      payload.nombre !== undefined ? payload.nombre : (current ? current.nombre : ""),
      payload.diaSemana !== undefined ? payload.diaSemana : (current ? current.diaSemana : ""),
      payload.hora !== undefined ? payload.hora : (current ? current.hora : ""),
      payload.tipo !== undefined ? payload.tipo : (current ? current.tipo : "regular"),
      payload.tipo === "especial" ? (payload.fechaEspecial !== undefined ? payload.fechaEspecial : (current ? current.fechaEspecial : null)) : null,
      duracionMinutos,
      cierreAutomatico,
      payload.estado !== undefined ? payload.estado : (current ? current.estado : "activo"),
      id,
    ],
  );

  return result.rows[0] ? mapServicio(result.rows[0]) : null;
}

async function listNinos(filters = {}) {
  const conditions = [];
  const params = [];
  let index = 1;

  if (filters.estado) {
    conditions.push(`n.estado = $${index++}`);
    params.push(filters.estado);
  }

  if (filters.turno) {
    conditions.push(`n.grupo_trabajo = $${index++}`);
    params.push(filters.turno);
  }

  if (filters.grupo_trabajo) {
    conditions.push(`n.grupo_trabajo = $${index++}`);
    params.push(filters.grupo_trabajo);
  }

  if (filters.servicioId) {
    conditions.push(`n.servicio_id = $${index++}`);
    params.push(Number(filters.servicioId));
  }

  if (filters.grupo) {
    conditions.push(`n.grupo = $${index++}`);
    params.push(filters.grupo);
  }

  if (filters.search) {
    conditions.push(`(n.nombre ILIKE $${index} OR n.responsable ILIKE $${index})`);
    params.push(`%${filters.search}%`);
    index += 1;
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { limit, offset, page } = buildPagination(filters);
  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM ninos n ${whereClause}`,
    params,
  );
  const total = countResult.rows[0].total;

  const result = await query(
    `SELECT
       n.id,
       n.nombre,
       DATE_PART('year', AGE(CURRENT_DATE, n.fecha_nacimiento))::int AS edad,
       n.fecha_nacimiento,
       n.genero,
       n.foto_url,
       n.grupo,
       n.grupo_trabajo,
       n.servicio_id,
       s.nombre AS servicio_nombre,
       n.turno,
       n.responsable,
       n.telefono_responsable,
       n.estado,
       n.creado_en
     FROM ninos n
     LEFT JOIN servicios s ON s.id = n.servicio_id
     ${whereClause}
     ORDER BY n.nombre ASC LIMIT $${index++} OFFSET $${index++}`,
    [...params, limit, offset],
  );

  return paginate(result.rows.map(mapNino), page, limit, total);
}

async function getNinoById(id) {
  const result = await query(
    `SELECT
       n.id,
       n.nombre,
       DATE_PART('year', AGE(CURRENT_DATE, n.fecha_nacimiento))::int AS edad,
       n.fecha_nacimiento,
       n.genero,
       n.foto_url,
       n.grupo,
       n.grupo_trabajo,
       n.servicio_id,
       s.nombre AS servicio_nombre,
       n.turno,
       n.responsable,
       n.telefono_responsable,
       n.estado,
       n.creado_en
     FROM ninos n
     LEFT JOIN servicios s ON s.id = n.servicio_id
     WHERE n.id = $1`,
    [id],
  );
  return result.rows[0] ? mapNino(result.rows[0]) : null;
}

async function createNino(payload) {
  const result = await query(
    `INSERT INTO ninos (
       nombre,
       fecha_nacimiento,
       genero,
       foto_url,
       grupo,
       grupo_trabajo,
       servicio_id,
       turno,
       responsable,
       telefono_responsable,
       estado
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING
       id,
       nombre,
       DATE_PART('year', AGE(CURRENT_DATE, fecha_nacimiento))::int AS edad,
       fecha_nacimiento,
       genero,
       foto_url,
       grupo,
       grupo_trabajo,
       servicio_id,
       turno,
       responsable,
       telefono_responsable,
       estado,
       creado_en`,
    [
      payload.nombre,
      payload.fechaNacimiento || null,
      payload.genero || null,
      payload.fotoUrl || null,
      payload.grupo,
      payload.grupoTrabajo || payload.turno || "grupo-a",
      payload.servicioId,
      payload.turno || "grupo-a",
      payload.responsable || "",
      payload.telefonoResponsable || "",
      payload.estado || "activo",
    ],
  );

  const created = result.rows[0];
  if (created?.servicio_id) {
    const servicioResult = await query("SELECT nombre FROM servicios WHERE id = $1", [created.servicio_id]);
    created.servicio_nombre = servicioResult.rows[0]?.nombre || null;
  }

  return mapNino(created);
}

async function updateNino(id, payload) {
  const result = await query(
    `UPDATE ninos
     SET
       nombre = $1,
       fecha_nacimiento = $2,
       genero = $3,
       foto_url = $4,
       grupo = $5,
       grupo_trabajo = $6,
       servicio_id = $7,
       turno = COALESCE($8, turno),
       responsable = $9,
       telefono_responsable = $10,
       estado = $11
     WHERE id = $12
     RETURNING
       id,
       nombre,
       DATE_PART('year', AGE(CURRENT_DATE, fecha_nacimiento))::int AS edad,
       fecha_nacimiento,
       genero,
       foto_url,
       grupo,
       grupo_trabajo,
       servicio_id,
       turno,
       responsable,
       telefono_responsable,
       estado,
       creado_en`,
    [
      payload.nombre,
      payload.fechaNacimiento,
      payload.genero || null,
      payload.fotoUrl || null,
      payload.grupo,
      payload.grupoTrabajo || payload.turno,
      payload.servicioId,
      payload.turno || null,
      payload.responsable || "",
      payload.telefonoResponsable || "",
      payload.estado || "activo",
      id,
    ],
  );

  if (!result.rows[0]) {
    return null;
  }

  const updated = result.rows[0];
  if (updated.servicio_id) {
    const servicioResult = await query("SELECT nombre FROM servicios WHERE id = $1", [updated.servicio_id]);
    updated.servicio_nombre = servicioResult.rows[0]?.nombre || null;
  }

  return mapNino(updated);
}

async function deleteNino(id) {
  const result = await query("DELETE FROM ninos WHERE id = $1", [id]);
  return result.rowCount > 0;
}

async function findNinoByNombre(nombre) {
  const result = await query(
    `SELECT id, nombre, grupo, estado, responsable, telefono_responsable, fecha_nacimiento
     FROM ninos
     WHERE nombre ILIKE $1 AND estado = 'activo'
     ORDER BY nombre ASC
     LIMIT 10`,
    [`%${nombre}%`]
  );
  return result.rows.map(mapNino);
}

async function partialUpdateNino(id, fields) {
  const sets = [];
  const params = [];
  let index = 1;

  if (fields.nombre !== undefined) {
    sets.push(`nombre = $${index++}`);
    params.push(fields.nombre);
  }
  if (fields.grupo !== undefined) {
    sets.push(`grupo = $${index++}`);
    params.push(fields.grupo);
  }
  if (fields.responsable !== undefined) {
    sets.push(`responsable = $${index++}`);
    params.push(fields.responsable);
  }
  if (fields.telefonoResponsable !== undefined) {
    sets.push(`telefono_responsable = $${index++}`);
    params.push(fields.telefonoResponsable);
  }

  if (sets.length === 0) return null;

  params.push(id);
  const result = await query(
    `UPDATE ninos SET ${sets.join(', ')} WHERE id = $${index}
     RETURNING id, nombre, DATE_PART('year', AGE(CURRENT_DATE, fecha_nacimiento))::int AS edad,
       fecha_nacimiento, genero, foto_url, grupo, grupo_trabajo,
       servicio_id, turno, responsable, telefono_responsable, estado, creado_en`,
    params
  );
  return result.rows[0] ? mapNino(result.rows[0]) : null;
}

async function listStaff(filters = {}) {
  const conditions = [];
  const params = [];
  let index = 1;

  if (filters.estado) {
    conditions.push(`estado = $${index++}`);
    params.push(filters.estado);
  }

  if (filters.grupo) {
    conditions.push(`grupo = $${index++}`);
    params.push(filters.grupo);
  }

  if (filters.search) {
    conditions.push(`(nombre ILIKE $${index} OR email ILIKE $${index} OR telefono ILIKE $${index})`);
    params.push(`%${filters.search}%`);
    index += 1;
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { limit, offset, page } = buildPagination(filters);
  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM staff ${whereClause}`,
    params,
  );
  const total = countResult.rows[0].total;

  const result = await query(
    `SELECT id, nombre, telefono, email, fecha_cumpleanos, genero, cargo, grupo, grupo_rotacion, foto_url, estado, creado_en
     FROM staff
     ${whereClause}
     ORDER BY nombre ASC LIMIT $${index++} OFFSET $${index++}`,
    [...params, limit, offset],
  );

  return paginate(result.rows.map(mapStaff), page, limit, total);
}

async function getStaffById(id) {
  const result = await query(
    "SELECT id, nombre, telefono, email, fecha_cumpleanos, genero, cargo, grupo, grupo_rotacion, foto_url, estado, creado_en FROM staff WHERE id = $1",
    [id],
  );
  return result.rows[0] ? mapStaff(result.rows[0]) : null;
}

async function createStaff(payload) {
  const result = await query(
    `INSERT INTO staff (nombre, telefono, email, fecha_cumpleanos, genero, grupo, grupo_rotacion, foto_url, estado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, nombre, telefono, email, fecha_cumpleanos, genero, cargo, grupo, grupo_rotacion, foto_url, estado, creado_en`,
    [
      payload.nombre,
      payload.telefono || "",
      payload.email || null,
      payload.fechaCumpleanos || null,
      payload.genero || null,
      payload.grupo || null,
      payload.grupoRotacion || null,
      payload.fotoUrl || null,
      payload.estado || "activo",
    ],
  );
  return mapStaff(result.rows[0]);
}

async function updateStaff(id, payload) {
  const result = await query(
    `UPDATE staff
     SET nombre = $1, telefono = $2, email = $3, fecha_cumpleanos = $4, genero = $5, grupo = $6, grupo_rotacion = $7, foto_url = $8, estado = $9
     WHERE id = $10
     RETURNING id, nombre, telefono, email, fecha_cumpleanos, genero, cargo, grupo, grupo_rotacion, foto_url, estado, creado_en`,
    [
      payload.nombre,
      payload.telefono || "",
      payload.email || null,
      payload.fechaCumpleanos || null,
      payload.genero || null,
      payload.grupo || null,
      payload.grupoRotacion || null,
      payload.fotoUrl || null,
      payload.estado || "activo",
      id,
    ],
  );
  return result.rows[0] ? mapStaff(result.rows[0]) : null;
}

async function deleteStaff(id) {
  const result = await query("DELETE FROM staff WHERE id = $1", [id]);
  return result.rowCount > 0;
}

async function isServiceExpired(fecha, servicioId) {
  const s = await getServicioById(servicioId);
  if (!s) return false;
  if (s.cierreAutomatico === false) return false;

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const todayLocal = `${year}-${month}-${day}`;

  if (fecha < todayLocal) return true;
  if (fecha > todayLocal) return false;

  const [h, m] = s.hora.split(":").map(Number);
  const start = new Date();
  start.setHours(h, m, 0, 0);
  const end = new Date(start.getTime() + (s.duracionMinutos || 90) * 60000);
  return now > end;
}

async function checkAndApplyAutoClosure(fecha, servicioId) {
  const s = await getServicioById(servicioId);
  if (s && s.cierreAutomatico === false) return false;

  if (await isServiceExpired(fecha, servicioId)) {
    const res = await query(
      `SELECT 1 FROM asistencias WHERE fecha = $1 AND servicio_id = $2 AND cerrada = FALSE AND reabierta_manualmente = FALSE
       UNION
       SELECT 1 FROM asistencias_maestros WHERE fecha = $1 AND servicio_id = $2 AND cerrada = FALSE AND reabierta_manualmente = FALSE
       LIMIT 1`,
      [fecha, servicioId],
    );
    if (res.rows.length > 0) {
      await closeAttendance(fecha, servicioId, "Sistema (Automático)");
      return true;
    }
  }
  return false;
}

async function listAttendances(filters = {}) {
  const conditions = [];
  const params = [];
  let index = 1;

  if (filters.fecha) {
    conditions.push(`a.fecha = $${index++}`);
    params.push(filters.fecha);
  }

  if (filters.turno) {
    conditions.push(`a.grupo_trabajo = $${index++}`);
    params.push(filters.turno);
  }

  if (filters.grupo_trabajo) {
    conditions.push(`a.grupo_trabajo = $${index++}`);
    params.push(filters.grupo_trabajo);
  }

  if (filters.servicioId) {
    conditions.push(`(a.servicio_id = $${index++} OR a.servicio_id IS NULL)`);
    params.push(Number(filters.servicioId));
  }

  if (filters.grupo) {
    conditions.push(`n.grupo = $${index++}`);
    params.push(filters.grupo);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const limitClause = filters.limit ? `LIMIT ${Number(filters.limit)}` : "";
  const result = await query(
    `SELECT
       a.id,
       a.fecha,
       a.turno,
       a.grupo_trabajo,
       a.nino_id,
       n.nombre AS nino_nombre,
       n.grupo,
       a.maestro_id,
       m.nombre AS maestro_nombre,
       a.presente,
       a.maestro_presente,
       a.justificacion,
       a.registrado_por,
       a.creado_en,
       a.servicio_id,
       a.cerrada,
       a.cerrada_por,
       a.cerrada_en,
       a.reabierta_manualmente
     FROM asistencias a
     INNER JOIN ninos n ON n.id = a.nino_id
     LEFT JOIN maestros m ON m.id = a.maestro_id
     ${whereClause}
     ORDER BY a.fecha DESC, n.nombre ASC
     ${limitClause}`,
    params,
  );

  return result.rows.map(mapAttendance);
}

async function listTeacherAttendances(filters = {}) {
  const conditions = [];
  const params = [];
  let index = 1;

  if (filters.fecha) {
    conditions.push(`am.fecha = $${index++}`);
    params.push(filters.fecha);
  }

  if (filters.turno) {
    conditions.push(`am.grupo_trabajo = $${index++}`);
    params.push(filters.turno);
  }

  if (filters.grupo_trabajo) {
    conditions.push(`am.grupo_trabajo = $${index++}`);
    params.push(filters.grupo_trabajo);
  }

  if (filters.servicioId) {
    conditions.push(`(am.servicio_id = $${index++} OR am.servicio_id IS NULL)`);
    params.push(Number(filters.servicioId));
  }

  if (filters.grupo) {
    conditions.push(`m.grupo = $${index++}`);
    params.push(filters.grupo);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await query(
    `SELECT DISTINCT ON (m.id, am.fecha, am.servicio_id)
       am.id,
       am.fecha,
       am.turno,
       am.grupo_trabajo,
       am.maestro_id,
       m.nombre AS maestro_nombre,
       m.grupo,
       am.presente,
       am.justificacion,
       am.registrado_por,
       am.creado_en,
       am.servicio_id,
       am.cerrada,
       am.cerrada_por,
       am.cerrada_en,
       am.reabierta_manualmente
     FROM asistencias_maestros am
     INNER JOIN maestros m ON m.id = am.maestro_id
     ${whereClause}
     ORDER BY m.id, am.fecha DESC, am.servicio_id, m.nombre ASC`,
    params,
  );

  return result.rows.map(mapTeacherAttendance);
}

async function upsertAttendance(payload) {
  const ninoResult = await query("SELECT grupo FROM ninos WHERE id = $1", [payload.ninoId]);
  const grupo = ninoResult.rows[0]?.grupo || null;

  const checkReopened = await query(
    `SELECT 1 FROM asistencias a
     INNER JOIN ninos n ON n.id = a.nino_id
     WHERE a.fecha = $1 AND a.servicio_id = $2 AND n.grupo = $3 AND a.reabierta_manualmente = TRUE
     LIMIT 1`,
    [payload.fecha, payload.servicioId, grupo]
  );
  const isReopened = checkReopened.rows.length > 0;

  if (await isServiceExpired(payload.fecha, payload.servicioId) && !isReopened) {
    // Intentar cerrar formalmente los registros existentes si no se ha hecho
    await checkAndApplyAutoClosure(payload.fecha, payload.servicioId);
    throw new Error("El tiempo para registrar asistencia en este servicio ha expirado (Cierre Automático).");
  }

  const check = await query(
    "SELECT cerrada FROM asistencias WHERE fecha = $1 AND servicio_id = $2 AND nino_id = $3 LIMIT 1",
    [payload.fecha, payload.servicioId, payload.ninoId],
  );
  if (check.rows[0]?.cerrada) {
    throw new Error("La asistencia para esta fecha y servicio esta cerrada.");
  }

  const result = await query(
    `INSERT INTO asistencias (
       fecha,
       turno,
       grupo_trabajo,
       servicio_id,
       nino_id,
       maestro_id,
       presente,
       maestro_presente,
       justificacion,
       registrado_por,
       reabierta_manualmente
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (fecha, servicio_id, nino_id)
     DO UPDATE SET
       maestro_id = EXCLUDED.maestro_id,
       presente = EXCLUDED.presente,
       maestro_presente = EXCLUDED.maestro_presente,
       justificacion = EXCLUDED.justificacion,
       registrado_por = EXCLUDED.registrado_por,
       grupo_trabajo = EXCLUDED.grupo_trabajo,
       reabierta_manualmente = EXCLUDED.reabierta_manualmente
     RETURNING id`,
    [
      payload.fecha,
      payload.turno,
      payload.grupoTrabajo || payload.turno,
      payload.servicioId,
      payload.ninoId,
      payload.maestroId || null,
      payload.presente,
      payload.maestroPresente,
      payload.justificacion || null,
      payload.registradoPor,
      isReopened,
    ],
  );

  const joined = await query(
    `SELECT
       a.id,
       a.fecha,
       a.turno,
       a.grupo_trabajo,
       a.servicio_id,
       a.nino_id,
       n.nombre AS nino_nombre,
       n.grupo,
       a.maestro_id,
       m.nombre AS maestro_nombre,
       a.presente,
       a.maestro_presente,
       a.justificacion,
       a.registrado_por,
       a.creado_en,
       a.cerrada,
       a.cerrada_por,
       a.cerrada_en,
       a.reabierta_manualmente
     FROM asistencias a
     INNER JOIN ninos n ON n.id = a.nino_id
     LEFT JOIN maestros m ON m.id = a.maestro_id
     WHERE a.id = $1`,
    [result.rows[0].id],
  );

  return mapAttendance(joined.rows[0]);
}

async function upsertTeacherAttendance(payload) {
  const maestroResult = await query("SELECT grupo FROM maestros WHERE id = $1", [payload.maestroId]);
  const grupo = maestroResult.rows[0]?.grupo || null;

  const checkReopened = await query(
    `SELECT 1 FROM asistencias_maestros am
     INNER JOIN maestros m ON m.id = am.maestro_id
     WHERE am.fecha = $1 AND am.servicio_id = $2 AND m.grupo = $3 AND am.reabierta_manualmente = TRUE
     LIMIT 1`,
    [payload.fecha, payload.servicioId, grupo]
  );
  const isReopened = checkReopened.rows.length > 0;

  if (await isServiceExpired(payload.fecha, payload.servicioId) && !isReopened) {
    await checkAndApplyAutoClosure(payload.fecha, payload.servicioId);
    throw new Error("El tiempo para registrar asistencia en este servicio ha expirado (Cierre Automático).");
  }

  const check = await query(
    "SELECT cerrada FROM asistencias_maestros WHERE fecha = $1 AND servicio_id = $2 AND maestro_id = $3 LIMIT 1",
    [payload.fecha, payload.servicioId, payload.maestroId],
  );
  if (check.rows[0]?.cerrada) {
    throw new Error("La asistencia para esta fecha y servicio esta cerrada.");
  }

  const result = await query(
    `INSERT INTO asistencias_maestros (
       fecha,
       turno,
       grupo_trabajo,
       servicio_id,
       maestro_id,
       presente,
       justificacion,
       registrado_por,
       reabierta_manualmente
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (fecha, servicio_id, maestro_id)
     DO UPDATE SET
       presente = EXCLUDED.presente,
       justificacion = EXCLUDED.justificacion,
       registrado_por = EXCLUDED.registrado_por,
       grupo_trabajo = EXCLUDED.grupo_trabajo,
       reabierta_manualmente = EXCLUDED.reabierta_manualmente
     RETURNING id`,
    [
      payload.fecha,
      payload.turno,
      payload.grupoTrabajo || payload.turno,
      payload.servicioId,
      payload.maestroId,
      payload.presente,
      payload.justificacion || null,
      payload.registradoPor,
      isReopened,
    ],
  );

  const joined = await query(
    `SELECT
       am.id,
       am.fecha,
       am.turno,
       am.grupo_trabajo,
       am.servicio_id,
       am.maestro_id,
       m.nombre AS maestro_nombre,
       m.grupo,
       am.presente,
       am.justificacion,
       am.registrado_por,
       am.creado_en,
       am.cerrada,
       am.cerrada_por,
       am.cerrada_en,
       am.reabierta_manualmente
     FROM asistencias_maestros am
     INNER JOIN maestros m ON m.id = am.maestro_id
     WHERE am.id = $1`,
    [result.rows[0].id],
  );

  return mapTeacherAttendance(joined.rows[0]);
}

async function getDashboardSummary(filters = {}) {
  if (filters.fecha && filters.servicioId) {
    await checkAndApplyAutoClosure(filters.fecha, Number(filters.servicioId));
  }

  const todayRes = await query("SELECT CURRENT_DATE::text as today");
  const todayStr = todayRes.rows[0].today;

  let targetFecha = filters.fecha;
  let targetServicioId = filters.servicioId ? Number(filters.servicioId) : null;
  let targetServicioNombre = "";

  if (!targetFecha && !targetServicioId) {
    // 1. Try finding an open service for today
    const openToday = await query(
      `SELECT a.servicio_id, s.nombre as servicio_nombre
       FROM asistencias a
       LEFT JOIN servicios s ON s.id = a.servicio_id
       WHERE a.fecha = CURRENT_DATE AND a.cerrada = FALSE
       ORDER BY a.creado_en DESC
       LIMIT 1`
    );

    if (openToday.rows.length > 0) {
      targetFecha = todayStr;
      targetServicioId = openToday.rows[0].servicio_id;
      targetServicioNombre = openToday.rows[0].servicio_nombre;
    } else {
      // 2. Try finding the latest closed service for today
      const closedToday = await query(
        `SELECT a.servicio_id, s.nombre as servicio_nombre
         FROM asistencias a
         LEFT JOIN servicios s ON s.id = a.servicio_id
         WHERE a.fecha = CURRENT_DATE
         ORDER BY a.creado_en DESC
         LIMIT 1`
      );

      if (closedToday.rows.length > 0) {
        targetFecha = todayStr;
        targetServicioId = closedToday.rows[0].servicio_id;
        targetServicioNombre = closedToday.rows[0].servicio_nombre;
      } else {
        // 3. Check if today is a scheduled service day (to show 0s instead of falling back to previous day)
        const scheduledToday = await query(
          `SELECT id, nombre
           FROM servicios
           WHERE ((dia_semana = (
              CASE EXTRACT(DOW FROM CURRENT_DATE)
                WHEN 0 THEN 'domingo'
                WHEN 1 THEN 'lunes'
                WHEN 2 THEN 'martes'
                WHEN 3 THEN 'miercoles'
                WHEN 4 THEN 'jueves'
                WHEN 5 THEN 'viernes'
                WHEN 6 THEN 'sabado'
              END
           ) AND tipo = 'regular') OR (fecha_especial = CURRENT_DATE AND tipo = 'especial'))
             AND estado = 'activo'
           ORDER BY hora ASC
           LIMIT 1`
        );

        if (scheduledToday.rows.length > 0) {
          targetFecha = todayStr;
          targetServicioId = scheduledToday.rows[0].id;
          targetServicioNombre = scheduledToday.rows[0].nombre;
        } else {
          // 4. Absolute latest service registered (fallback for non-service days)
          const latestInfo = await query(
            `SELECT a.fecha::text as fecha, a.servicio_id, s.nombre as servicio_nombre
             FROM asistencias a
             LEFT JOIN servicios s ON s.id = a.servicio_id
             ORDER BY a.fecha DESC, a.creado_en DESC
             LIMIT 1`,
          );

          if (latestInfo.rows.length > 0) {
            targetFecha = latestInfo.rows[0].fecha;
            targetServicioId = latestInfo.rows[0].servicio_id;
            targetServicioNombre = latestInfo.rows[0].servicio_nombre;
          }
        }
      }
    }
  } else if (!targetServicioId) {
    // targetFecha is provided, find latest service for that date
    const latestForDate = await query(
      `SELECT a.servicio_id, s.nombre as servicio_nombre
       FROM asistencias a
       LEFT JOIN servicios s ON s.id = a.servicio_id
       WHERE a.fecha = $1
       ORDER BY a.creado_en DESC
       LIMIT 1`,
      [targetFecha]
    );
    if (latestForDate.rows.length > 0) {
      targetServicioId = latestForDate.rows[0].servicio_id;
      targetServicioNombre = latestForDate.rows[0].servicio_nombre;
    }
  } else if (!targetFecha) {
    // targetServicioId is provided, default to today
    targetFecha = todayStr;
  }

  if (!targetFecha) targetFecha = todayStr;

  if (targetServicioId && !targetServicioNombre) {
    const sResult = await query("SELECT nombre FROM servicios WHERE id = $1", [targetServicioId]);
    targetServicioNombre = sResult.rows[0]?.nombre || "";
  }

  const totals = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM ninos WHERE estado = 'activo') AS total_ninos_activos,
       (SELECT COUNT(*)::int FROM maestros WHERE estado = 'activo') AS total_maestros_activos,
       (SELECT COUNT(*)::int FROM asistencias WHERE fecha = $1 AND servicio_id = $2) AS asistencias_hoy,
       (SELECT COUNT(*)::int FROM asistencias WHERE fecha = $1 AND servicio_id = $2 AND presente = TRUE) AS presentes_hoy`,
    [targetFecha, targetServicioId],
  );

  const attendanceByTurn = await query(
    `SELECT
       turno,
       COUNT(*)::int AS total,
       SUM(CASE WHEN presente = TRUE THEN 1 ELSE 0 END)::int AS presentes
     FROM asistencias
     WHERE fecha = $1 AND servicio_id = $2
     GROUP BY turno
     ORDER BY turno ASC`,
    [targetFecha, targetServicioId],
  );

  const attendanceByGroup = await query(
    `SELECT
       n.grupo,
       COUNT(*)::int AS total,
       SUM(CASE WHEN a.presente = TRUE THEN 1 ELSE 0 END)::int AS presentes
     FROM asistencias a
     INNER JOIN ninos n ON n.id = a.nino_id
     WHERE a.fecha = $1 AND a.servicio_id = $2
     GROUP BY n.grupo
     ORDER BY n.grupo ASC`,
    [targetFecha, targetServicioId],
  );

  const teacherTotals = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM maestros WHERE estado = 'activo') AS total_maestros,
       (SELECT COUNT(*)::int FROM asistencias_maestros WHERE fecha = $1 AND servicio_id = $2 AND presente = TRUE) AS maestros_presentes_hoy`,
    [targetFecha, targetServicioId],
  );

  const recent = await listAttendances({ limit: 10 });

  const ninosPorAula = await query(
    `SELECT
       grupo,
       SUM(CASE WHEN genero = 'Varon' OR genero = 'M' THEN 1 ELSE 0 END)::int AS ninos,
       SUM(CASE WHEN genero = 'Mujer' OR genero = 'F' THEN 1 ELSE 0 END)::int AS ninas,
       COUNT(*)::int AS total
     FROM ninos
     WHERE estado = 'activo'
     GROUP BY grupo
     ORDER BY grupo ASC`,
  );

  const ninosCumpleanosMes = await query(
    `SELECT COUNT(*)::int as count
     FROM ninos
     WHERE estado = 'activo'
       AND DATE_PART('month', fecha_nacimiento) = DATE_PART('month', CURRENT_DATE)`
  );

  let ultimoServicio = null;
  if (targetFecha && targetServicioId) {
    const { getCatalogSettings } = require("./catalogs");
    const catalogs = await getCatalogSettings();
    const aulas = catalogs.aulas;

    // Stats for children
    const childStats = await query(
      `SELECT
         n.grupo,
         SUM(CASE WHEN n.genero = 'Varon' OR n.genero = 'M' THEN 1 ELSE 0 END)::int AS ninos_presentes,
         SUM(CASE WHEN n.genero = 'Mujer' OR n.genero = 'F' THEN 1 ELSE 0 END)::int AS ninas_presentes,
         SUM(CASE WHEN (n.genero IS NULL OR n.genero NOT IN ('Varon', 'Mujer', 'M', 'F')) THEN 1 ELSE 0 END)::int AS sin_especificar_presentes,
         COUNT(*)::int AS total_registrados,
         COUNT(*)::int AS total_presentes
       FROM asistencias a
       INNER JOIN ninos n ON n.id = a.nino_id
       WHERE a.fecha = $1 AND a.servicio_id = $2 AND a.presente = TRUE
       GROUP BY n.grupo
       ORDER BY n.grupo ASC`,
      [targetFecha, targetServicioId],
    );

    // Stats for teachers
    const teacherStats = await query(
      `SELECT
         SUM(CASE WHEN m.genero = 'Varon' OR m.genero = 'M' THEN 1 ELSE 0 END)::int AS varones,
         SUM(CASE WHEN m.genero = 'Mujer' OR m.genero = 'F' THEN 1 ELSE 0 END)::int AS mujeres,
         SUM(CASE WHEN (m.genero IS NULL OR m.genero NOT IN ('Varon', 'Mujer', 'M', 'F')) THEN 1 ELSE 0 END)::int AS sin_especificar,
         COUNT(*)::int AS total
       FROM asistencias_maestros am
       INNER JOIN maestros m ON m.id = am.maestro_id
       WHERE am.fecha = $1 AND am.servicio_id = $2 AND am.presente = TRUE`,
      [targetFecha, targetServicioId]
    );

    // Stats for staff
    const staffStats = await query(
      `SELECT
         SUM(CASE WHEN s.genero = 'Varon' OR s.genero = 'M' THEN 1 ELSE 0 END)::int AS varones,
         SUM(CASE WHEN s.genero = 'Mujer' OR s.genero = 'F' THEN 1 ELSE 0 END)::int AS mujeres,
         SUM(CASE WHEN (s.genero IS NULL OR s.genero NOT IN ('Varon', 'Mujer', 'M', 'F')) THEN 1 ELSE 0 END)::int AS sin_especificar,
         COUNT(*)::int AS total
       FROM asistencias_staff ast
       INNER JOIN staff s ON s.id = ast.staff_id
       WHERE ast.fecha = $1 AND ast.servicio_id = $2 AND ast.presente = TRUE`,
      [targetFecha, targetServicioId]
    );

    // Supervisors/Coordinadores present (User records with role supervisor or admin who are active)
    // Attempt to get gender from maestros or staff table
    const supervisorStats = await query(
      `WITH present_supervisors AS (
         SELECT DISTINCT u.id, u.email, u.maestro_id
         FROM users u
         WHERE u.role IN ('supervisor', 'admin')
           AND u.estado = 'activo'
           AND u.nombre IN (
             SELECT registrado_por
             FROM asistencias
             WHERE fecha = $1 AND servicio_id = $2
             UNION
             SELECT registrado_por
             FROM asistencias_maestros
             WHERE fecha = $1 AND servicio_id = $2
           )
       )
       SELECT
         SUM(CASE WHEN COALESCE(m.genero, s.genero) IN ('Varon', 'M') THEN 1 ELSE 0 END)::int AS varones,
         SUM(CASE WHEN COALESCE(m.genero, s.genero) IN ('Mujer', 'F') THEN 1 ELSE 0 END)::int AS mujeres,
         SUM(CASE WHEN (COALESCE(m.genero, s.genero) IS NULL OR COALESCE(m.genero, s.genero) NOT IN ('Varon', 'Mujer', 'M', 'F')) THEN 1 ELSE 0 END)::int AS sin_especificar,
         COUNT(*)::int AS total
       FROM present_supervisors ps
       LEFT JOIN maestros m ON m.id = ps.maestro_id
       LEFT JOIN staff s ON s.email = ps.email`,
      [targetFecha, targetServicioId]
    );

    const statsMap = new Map();
    childStats.rows.forEach(row => {
      statsMap.set(row.grupo, {
        grupo: row.grupo,
        ninosPresentes: row.ninos_presentes,
        ninasPresentes: row.ninas_presentes,
        sinEspecificarPresentes: row.sin_especificar_presentes,
        totalRegistrados: row.total_registrados,
        totalPresentes: row.total_presentes,
      });
    });

    const finalStats = aulas.map(aula => {
      if (statsMap.has(aula)) {
        return statsMap.get(aula);
      }
      return {
        grupo: aula,
        ninosPresentes: 0,
        ninasPresentes: 0,
        sinEspecificarPresentes: 0,
        totalRegistrados: 0,
        totalPresentes: 0,
      };
    });

    const totalNinosVarones = finalStats.reduce((acc, s) => acc + s.ninosPresentes, 0);
    const totalNinosMujeres = finalStats.reduce((acc, s) => acc + s.ninasPresentes, 0);
    const totalNinosSinEspecificar = finalStats.reduce((acc, s) => acc + (s.sinEspecificarPresentes || 0), 0);
    const totalNinos = totalNinosVarones + totalNinosMujeres + totalNinosSinEspecificar;

    const tStats = teacherStats.rows[0] || { varones: 0, mujeres: 0, sin_especificar: 0, total: 0 };
    const sStats = staffStats.rows[0] || { varones: 0, mujeres: 0, sin_especificar: 0, total: 0 };
    const supStats = supervisorStats.rows[0] || { varones: 0, mujeres: 0, sin_especificar: 0, total: 0 };

    const totalAdultosVarones = (tStats.varones || 0) + (sStats.varones || 0) + (supStats.varones || 0);
    const totalAdultosMujeres = (tStats.mujeres || 0) + (sStats.mujeres || 0) + (supStats.mujeres || 0);
    const totalAdultosSinEspecificar = (tStats.sin_especificar || 0) + (sStats.sin_especificar || 0) + (supStats.sin_especificar || 0);
    const totalAdultos = totalAdultosVarones + totalAdultosMujeres + totalAdultosSinEspecificar;

    const resumenIARes = await query(
      "SELECT resumen FROM servicio_resumenes_ia WHERE fecha = $1 AND servicio_id = $2 LIMIT 1",
      [targetFecha, targetServicioId]
    );
    const resumenIAVal = resumenIARes.rows[0]?.resumen || null;

    ultimoServicio = {
      fecha: targetFecha,
      servicioId: targetServicioId,
      servicioNombre: targetServicioNombre,
      resumenIA: resumenIAVal,
      stats: finalStats,
      personal: {
        maestros: {
          varones: tStats.varones || 0,
          mujeres: tStats.mujeres || 0,
          sinEspecificar: tStats.sin_especificar || 0,
          total: tStats.total || 0,
        },
        staff: {
          varones: sStats.varones || 0,
          mujeres: sStats.mujeres || 0,
          sinEspecificar: sStats.sin_especificar || 0,
          total: sStats.total || 0,
        },
        supervisores: {
          varones: supStats.varones || 0,
          mujeres: supStats.mujeres || 0,
          sinEspecificar: supStats.sin_especificar || 0,
          total: supStats.total || 0,
        },
      },
      totalGeneralServicio: {
        ninos: {
          varones: totalNinosVarones,
          mujeres: totalNinosMujeres,
          sinEspecificar: totalNinosSinEspecificar,
          total: totalNinos
        },
        adultos: {
          varones: totalAdultosVarones,
          mujeres: totalAdultosMujeres,
          sinEspecificar: totalAdultosSinEspecificar,
          total: totalAdultos
        },
        granTotal: totalNinos + totalAdultos
      }
    };
  }

  return {
    totalNinosActivos: totals.rows[0].total_ninos_activos,
    totalMaestrosActivos: totals.rows[0].total_maestros_activos,
    asistenciasRegistradasHoy: totals.rows[0].asistencias_hoy,
    presentesHoy: totals.rows[0].presentes_hoy,
    maestrosPresentesHoy: teacherTotals.rows[0].maestros_presentes_hoy,
    ninosCumpleanosMes: ninosCumpleanosMes.rows[0].count,
    asistenciaPorTurno: attendanceByTurn.rows.map((row) => ({
      turno: row.turno,
      total: row.total,
      presentes: row.presentes || 0,
    })),
    asistenciaPorGrupo: attendanceByGroup.rows.map((row) => ({
      grupo: row.grupo,
      total: row.total,
      presentes: row.presentes || 0,
    })),
    ninosPorAula: ninosPorAula.rows.map((row) => ({
      grupo: row.grupo,
      ninos: row.ninos,
      ninas: row.ninas,
      total: row.total,
    })),
    ultimoServicio,
    recientes: recent,
  };
}

async function getAttendanceReport(month) {
  const result = await query(
    `SELECT
       a.id,
       a.fecha::text as fecha,
       a.turno,
       a.grupo_trabajo,
       a.nino_id,
       n.nombre AS nino_nombre,
       n.grupo,
       a.presente,
       a.justificacion,
       a.servicio_id
     FROM asistencias a
     INNER JOIN ninos n ON n.id = a.nino_id
     WHERE TO_CHAR(a.fecha, 'YYYY-MM') = $1
     ORDER BY a.fecha DESC, n.nombre ASC`,
    [month],
  );

  return result.rows;
}

async function closeAttendance(fecha, servicioId, cerradaPor, grupo = null) {
  if (grupo) {
    if (cerradaPor === "Sistema (Automático)") {
      await Promise.all([
        query(
          `UPDATE asistencias a
           SET cerrada = TRUE, cerrada_por = $1, cerrada_en = NOW()
           FROM ninos n
           WHERE a.nino_id = n.id AND a.fecha = $2 AND a.servicio_id = $3 AND n.grupo = $4 AND a.reabierta_manualmente = FALSE`,
          [cerradaPor, fecha, servicioId, grupo],
        ),
        query(
          `UPDATE asistencias_maestros am
           SET cerrada = TRUE, cerrada_por = $1, cerrada_en = NOW()
           FROM maestros m
           WHERE am.maestro_id = m.id AND am.fecha = $2 AND am.servicio_id = $3 AND m.grupo = $4 AND am.reabierta_manualmente = FALSE`,
          [cerradaPor, fecha, servicioId, grupo],
        ),
      ]);
    } else {
      await Promise.all([
        query(
          `UPDATE asistencias a
           SET cerrada = TRUE, cerrada_por = $1, cerrada_en = NOW(), reabierta_manualmente = FALSE
           FROM ninos n
           WHERE a.nino_id = n.id AND a.fecha = $2 AND a.servicio_id = $3 AND n.grupo = $4`,
          [cerradaPor, fecha, servicioId, grupo],
        ),
        query(
          `UPDATE asistencias_maestros am
           SET cerrada = TRUE, cerrada_por = $1, cerrada_en = NOW(), reabierta_manualmente = FALSE
           FROM maestros m
           WHERE am.maestro_id = m.id AND am.fecha = $2 AND am.servicio_id = $3 AND m.grupo = $4`,
          [cerradaPor, fecha, servicioId, grupo],
        ),
      ]);
    }
  } else {
    if (cerradaPor === "Sistema (Automático)") {
      await Promise.all([
        query(
          "UPDATE asistencias SET cerrada = TRUE, cerrada_por = $1, cerrada_en = NOW() WHERE fecha = $2 AND servicio_id = $3 AND reabierta_manualmente = FALSE",
          [cerradaPor, fecha, servicioId],
        ),
        query(
          "UPDATE asistencias_maestros SET cerrada = TRUE, cerrada_por = $1, cerrada_en = NOW() WHERE fecha = $2 AND servicio_id = $3 AND reabierta_manualmente = FALSE",
          [cerradaPor, fecha, servicioId],
        ),
      ]);
    } else {
      await Promise.all([
        query(
          "UPDATE asistencias SET cerrada = TRUE, cerrada_por = $1, cerrada_en = NOW(), reabierta_manualmente = FALSE WHERE fecha = $2 AND servicio_id = $3",
          [cerradaPor, fecha, servicioId],
        ),
        query(
          "UPDATE asistencias_maestros SET cerrada = TRUE, cerrada_por = $1, cerrada_en = NOW(), reabierta_manualmente = FALSE WHERE fecha = $2 AND servicio_id = $3",
          [cerradaPor, fecha, servicioId],
        ),
      ]);
    }
  }
  return { success: true };
}

async function reopenAttendance(fecha, servicioId, grupo = null) {
  if (grupo) {
    await Promise.all([
      query(
        `UPDATE asistencias a
         SET cerrada = FALSE, cerrada_por = NULL, cerrada_en = NULL, reabierta_manualmente = TRUE
         FROM ninos n
         WHERE a.nino_id = n.id AND a.fecha = $1 AND a.servicio_id = $2 AND n.grupo = $3`,
        [fecha, servicioId, grupo],
      ),
      query(
        `UPDATE asistencias_maestros am
         SET cerrada = FALSE, cerrada_por = NULL, cerrada_en = NULL, reabierta_manualmente = TRUE
         FROM maestros m
         WHERE am.maestro_id = m.id AND am.fecha = $1 AND am.servicio_id = $2 AND m.grupo = $3`,
        [fecha, servicioId, grupo],
      ),
    ]);
  } else {
    await Promise.all([
      query(
        "UPDATE asistencias SET cerrada = FALSE, cerrada_por = NULL, cerrada_en = NULL, reabierta_manualmente = TRUE WHERE fecha = $1 AND servicio_id = $2",
        [fecha, servicioId],
      ),
      query(
        "UPDATE asistencias_maestros SET cerrada = FALSE, cerrada_por = NULL, cerrada_en = NULL, reabierta_manualmente = TRUE WHERE fecha = $1 AND servicio_id = $2",
        [fecha, servicioId],
      ),
    ]);
  }
  return { success: true };
}

async function getAulasStatus(fecha, servicioId) {
  await checkAndApplyAutoClosure(fecha, Number(servicioId));

  const { getCatalogSettings } = require("./catalogs");
  const catalogs = await getCatalogSettings();
  const aulas = catalogs.aulas;

  const result = await query(
    `SELECT n.grupo,
            MAX(a.cerrada::int) as cerrada,
            MAX(a.cerrada_por) as cerrada_por,
            MAX(a.cerrada_en::text) as cerrada_en,
            MAX(a.reabierta_manualmente::int) as reabierta_manualmente
     FROM asistencias a
     INNER JOIN ninos n ON n.id = a.nino_id
     WHERE a.fecha = $1 AND a.servicio_id = $2
     GROUP BY n.grupo`,
    [fecha, servicioId],
  );

  // Consultar si hay solicitudes de reapertura aprobadas para cada aula
  const reopenResult = await query(
    `SELECT DISTINCT grupo FROM attendance_reopen_requests
     WHERE fecha = $1 AND servicio_id = $2 AND estado = 'aprobada'`,
    [fecha, servicioId],
  );
  const aulasReabiertas = new Set(reopenResult.rows.map(r => r.grupo));

  const statusMap = new Map(result.rows.map((row) => [row.grupo, row]));
  const isExpired = await isServiceExpired(fecha, Number(servicioId));

  return aulas.map((aula) => {
    const status = statusMap.get(aula);
    // Si hay una solicitud de reapertura aprobada para este aula, está abierta
    if (aulasReabiertas.has(aula)) {
      return {
        grupo: aula,
        cerrada: false,
        cerradaPor: null,
        cerradaEn: null,
      };
    }
    if (status?.cerrada === 1) {
      return {
        grupo: aula,
        cerrada: true,
        cerradaPor: status.cerrada_por,
        cerradaEn: status.cerrada_en,
      };
    }
    if (isExpired && (!status || status.reabierta_manualmente !== 1)) {
      return {
        grupo: aula,
        cerrada: true,
        cerradaPor: "Sistema (Automático)",
        cerradaEn: new Date().toISOString(),
      };
    }
    return {
      grupo: aula,
      cerrada: false,
      cerradaPor: null,
      cerradaEn: null,
    };
  });
}

async function createReopenRequest(fecha, servicioId, grupo, solicitadoPor) {
  const result = await query(
    `INSERT INTO attendance_reopen_requests (fecha, servicio_id, grupo, solicitado_por, estado)
     VALUES ($1, $2, $3, $4, 'pendiente')
     ON CONFLICT ON CONSTRAINT attendance_reopen_requests_unica DO NOTHING
     RETURNING id`,
    [fecha, servicioId, grupo, solicitadoPor]
  );
  return { success: true, requestId: result.rows[0]?.id };
}

async function getReopenRequests(fecha, servicioId) {
  const params = [];
  let where = "estado = 'pendiente'";
  let index = 1;

  if (fecha) {
    where += ` AND fecha = $${index++}`;
    params.push(fecha);
  }
  if (servicioId) {
    where += ` AND servicio_id = $${index++}`;
    params.push(servicioId);
  }

  const result = await query(
    `SELECT id, fecha, servicio_id, grupo, solicitado_por, estado, creado_en
     FROM attendance_reopen_requests
     WHERE ${where}
     ORDER BY creado_en DESC`,
    params
  );
  return result.rows;
}

async function resolveReopenRequest(id, estado) {
  const result = await query(
    `UPDATE attendance_reopen_requests SET estado = $1 WHERE id = $2 RETURNING *`,
    [estado, id]
  );
  return result.rows[0];
}

async function getAdvancedReports(month) {
  const [daily, summary, byTurn, byGroup, teachers, childrenAlerts] = await Promise.all([
    getAttendanceReport(month),
    query(
      `SELECT
         COUNT(*)::int AS total_registros,
         SUM(CASE WHEN presente = TRUE THEN 1 ELSE 0 END)::int AS total_presentes,
         ROUND((SUM(CASE WHEN presente = TRUE THEN 1.0 ELSE 0 END) / NULLIF(COUNT(*), 0)) * 100, 2) AS porcentaje_general,
         (SELECT COUNT(*)::int FROM ninos WHERE estado = 'activo') AS total_ninos_activos,
         (SELECT COUNT(*)::int FROM ninos WHERE estado = 'activo' AND (genero = 'Varon' OR genero = 'M')) AS total_ninos_m,
         (SELECT COUNT(*)::int FROM ninos WHERE estado = 'activo' AND (genero = 'Mujer' OR genero = 'F')) AS total_ninos_f,
         (SELECT COUNT(*)::int FROM maestros WHERE estado = 'activo') AS total_maestros_activos,
         (SELECT COUNT(*)::int FROM maestros WHERE estado = 'activo' AND (genero = 'Varon' OR genero = 'M')) AS total_maestros_m,
         (SELECT COUNT(*)::int FROM maestros WHERE estado = 'activo' AND (genero = 'Mujer' OR genero = 'F')) AS total_maestros_f,
         (SELECT COUNT(*)::int FROM staff WHERE estado = 'activo') AS total_staff_activo,
         (SELECT COUNT(*)::int FROM staff WHERE estado = 'activo' AND (genero = 'Varon' OR genero = 'M')) AS total_staff_m,
         (SELECT COUNT(*)::int FROM staff WHERE estado = 'activo' AND (genero = 'Mujer' OR genero = 'F')) AS total_staff_f,
         (
           SELECT COUNT(*)::int
           FROM asistencias_maestros
           WHERE TO_CHAR(fecha, 'YYYY-MM') = $1 AND presente = TRUE
         ) AS total_maestros_presentes,
         (
           SELECT COUNT(*)::int
           FROM asistencias_staff
           WHERE TO_CHAR(fecha, 'YYYY-MM') = $1 AND presente = TRUE
         ) AS total_staff_presentes
       FROM asistencias
       WHERE TO_CHAR(fecha, 'YYYY-MM') = $1`,
      [month],
    ),
    query(
      `SELECT
         turno,
         COUNT(*)::int AS total_registros,
         SUM(CASE WHEN presente = TRUE THEN 1 ELSE 0 END)::int AS total_presentes,
         ROUND((SUM(CASE WHEN presente = TRUE THEN 1.0 ELSE 0 END) / NULLIF(COUNT(*), 0)) * 100, 2) AS porcentaje
       FROM asistencias
       WHERE TO_CHAR(fecha, 'YYYY-MM') = $1
       GROUP BY turno
       ORDER BY turno ASC`,
      [month],
    ),
    query(
      `SELECT
         n.grupo,
         COUNT(*)::int AS total_registros,
         SUM(CASE WHEN a.presente = TRUE THEN 1 ELSE 0 END)::int AS total_presentes,
         ROUND((SUM(CASE WHEN a.presente = TRUE THEN 1.0 ELSE 0 END) / NULLIF(COUNT(*), 0)) * 100, 2) AS porcentaje
       FROM asistencias a
       INNER JOIN ninos n ON n.id = a.nino_id
       WHERE TO_CHAR(a.fecha, 'YYYY-MM') = $1
       GROUP BY n.grupo
       ORDER BY n.grupo ASC`,
      [month],
    ),
    query(
      `SELECT
         m.id,
         m.nombre,
         m.grupo,
         m.turno,
         COUNT(am.id)::int AS total_registros,
         SUM(CASE WHEN am.presente = TRUE THEN 1 ELSE 0 END)::int AS dias_presente,
         ROUND((SUM(CASE WHEN am.presente = TRUE THEN 1.0 ELSE 0 END) / NULLIF(COUNT(am.id), 0)) * 100, 2) AS porcentaje
       FROM maestros m
       LEFT JOIN asistencias_maestros am
         ON am.maestro_id = m.id
        AND TO_CHAR(am.fecha, 'YYYY-MM') = $1
       WHERE m.estado = 'activo'
       GROUP BY m.id, m.nombre, m.grupo, m.turno
       ORDER BY dias_presente DESC, m.nombre ASC`,
      [month],
    ),
    query(
      `SELECT
         n.id,
         n.nombre,
         n.grupo,
         n.turno,
         COUNT(a.id)::int AS total_registros,
         SUM(CASE WHEN a.presente = TRUE THEN 1 ELSE 0 END)::int AS total_presentes,
         SUM(CASE WHEN a.presente = FALSE THEN 1 ELSE 0 END)::int AS total_ausencias,
         ROUND((SUM(CASE WHEN a.presente = TRUE THEN 1.0 ELSE 0 END) / NULLIF(COUNT(a.id), 0)) * 100, 2) AS porcentaje
       FROM ninos n
       LEFT JOIN asistencias a
         ON a.nino_id = n.id
        AND TO_CHAR(a.fecha, 'YYYY-MM') = $1
       WHERE n.estado = 'activo'
       GROUP BY n.id, n.nombre, n.grupo, n.turno
       HAVING COUNT(a.id) > 0
       ORDER BY total_ausencias DESC, n.nombre ASC
       LIMIT 10`,
      [month],
    ),
  ]);

  return {
    summary: {
      totalRegistros: summary.rows[0]?.total_registros || 0,
      totalPresentes: summary.rows[0]?.total_presentes || 0,
      porcentajeGeneral: summary.rows[0]?.porcentaje_general || 0,
      totalNinosActivos: summary.rows[0]?.total_ninos_activos || 0,
      totalNinosM: summary.rows[0]?.total_ninos_m || 0,
      totalNinosH: summary.rows[0]?.total_ninos_f || 0,
      totalMaestrosActivos: summary.rows[0]?.total_maestros_activos || 0,
      totalMaestrosM: summary.rows[0]?.total_maestros_m || 0,
      totalMaestrosH: summary.rows[0]?.total_maestros_f || 0,
      totalMaestrosPresentes: summary.rows[0]?.total_maestros_presentes || 0,
      totalStaffActivo: summary.rows[0]?.total_staff_activo || 0,
      totalStaffPresentes: summary.rows[0]?.total_staff_presentes || 0,
      totalStaffM: summary.rows[0]?.total_staff_m || 0,
      totalStaffH: summary.rows[0]?.total_staff_f || 0,
    },
    daily,
    byTurn: byTurn.rows,
    byGroup: byGroup.rows,
    teachers: teachers.rows.map(row => ({
      ...row,
      grupoTrabajo: row.grupo_trabajo
    })),
    childrenAlerts: childrenAlerts.rows,
  };
}

// ── EVENTOS ──

async function listEventos(filters = {}) {
  const conditions = [];
  const params = [];
  let index = 1;

  if (filters.estado) {
    conditions.push(`estado = $${index++}`);
    params.push(filters.estado);
  }

  if (filters.search) {
    conditions.push(`nombre ILIKE $${index++}`);
    params.push(`%${filters.search}%`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await query(
    `SELECT * FROM eventos ${whereClause} ORDER BY fecha DESC`,
    params
  );
  return result.rows.map(mapEvento);
}

async function getEventoById(id) {
  const result = await query("SELECT * FROM eventos WHERE id = $1", [id]);
  return result.rows[0] ? mapEvento(result.rows[0]) : null;
}

async function createEvento(payload) {
  const result = await query(
    `INSERT INTO eventos (nombre, descripcion, fecha, lugar, edad_minima, edad_maxima, cupos_limite, inversion, moneda, estado, hora_inicio, hora_fin, direccion, ubicacion_maps)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING *`,
    [
      payload.nombre,
      payload.descripcion,
      payload.fecha,
      payload.lugar,
      payload.edadMinima,
      payload.edadMaxima,
      payload.cuposLimite,
      payload.inversion,
      payload.moneda || "C$",
      payload.estado || "activo",
      payload.horaInicio || null,
      payload.horaFin || null,
      payload.direccion || null,
      payload.ubicacionMaps || null,
    ]
  );
  return mapEvento(result.rows[0]);
}

async function updateEvento(id, payload) {
  const current = await getEventoById(id);
  if (!current) return null;

  const result = await query(
    `UPDATE eventos
     SET nombre = $1, descripcion = $2, fecha = $3, lugar = $4, edad_minima = $5, edad_maxima = $6, cupos_limite = $7, inversion = $8, moneda = $9, estado = $10, hora_inicio = $11, hora_fin = $12, direccion = $13, ubicacion_maps = $14
     WHERE id = $15
     RETURNING *`,
    [
      payload.nombre !== undefined ? payload.nombre : current.nombre,
      payload.descripcion !== undefined ? payload.descripcion : current.descripcion,
      payload.fecha !== undefined ? payload.fecha : current.fecha,
      payload.lugar !== undefined ? payload.lugar : current.lugar,
      payload.edadMinima !== undefined ? payload.edadMinima : current.edadMinima,
      payload.edadMaxima !== undefined ? payload.edadMaxima : current.edadMaxima,
      payload.cuposLimite !== undefined ? payload.cuposLimite : current.cuposLimite,
      payload.inversion !== undefined ? payload.inversion : current.inversion,
      payload.moneda !== undefined ? payload.moneda : current.moneda,
      payload.estado !== undefined ? payload.estado : current.estado,
      payload.horaInicio !== undefined ? payload.horaInicio : current.horaInicio,
      payload.horaFin !== undefined ? payload.horaFin : current.horaFin,
      payload.direccion !== undefined ? payload.direccion : current.direccion,
      payload.ubicacionMaps !== undefined ? payload.ubicacionMaps : current.ubicacionMaps,
      id,
    ]
  );
  return result.rows[0] ? mapEvento(result.rows[0]) : null;
}

async function deleteEvento(id) {
  const result = await query("DELETE FROM eventos WHERE id = $1", [id]);
  return result.rowCount > 0;
}

async function listInscripciones(eventoId, filters = {}) {
  const conditions = ["evento_id = $1"];
  const params = [eventoId];
  let index = 2;

  if (filters.search) {
    conditions.push(`nombre_nino ILIKE $${index++}`);
    params.push(`%${filters.search}%`);
  }

  if (filters.estadoPago) {
    conditions.push(`estado_pago = $${index++}`);
    params.push(filters.estadoPago);
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;
  const result = await query(
    `SELECT * FROM evento_inscripciones ${whereClause} ORDER BY nombre_nino ASC`,
    params
  );
  return result.rows.map(mapInscripcion);
}

async function getInscripcionById(id) {
  const result = await query("SELECT * FROM evento_inscripciones WHERE id = $1", [id]);
  return result.rows[0] ? mapInscripcion(result.rows[0]) : null;
}

async function createInscripcion(payload) {
  const { generateQrToken } = require("./qr");
  const qrToken = generateQrToken();
  const asistio = payload.asistio || false;
  const result = await query(
    `INSERT INTO evento_inscripciones (
      evento_id, nino_id, nombre_nino, edad, grupo, responsable, telefono_responsable, telefono_alternativo, 
      estado_pago, monto_pagado, asistio, asistio_at, notas,
      autorizacion_firmada, firma_imagen, firma_fecha, autorizacion_fisica,
      parentesco_responsable, parentesco_otro_detalle, qr_token,
      padece_enfermedad, enfermedad_detalle, presenta_alergias, alergias_detalle, toma_medicamento, medicamento_detalle
    )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26)
     RETURNING *`,
    [
      payload.eventoId,
      payload.ninoId || null,
      payload.nombreNino,
      payload.edad,
      payload.grupo,
      payload.responsable,
      payload.telefonoResponsable,
      payload.telefonoAlternativo || null,
      payload.estadoPago || "pendiente",
      payload.montoPagado || 0,
      asistio,
      asistio ? new Date() : null,
      payload.notas || "",
      payload.autorizacionFirmada || false,
      payload.firmaImagen || null,
      payload.firmaFecha || null,
      payload.autorizacionFisica || false,
      payload.parentescoResponsable || null,
      payload.parentescoOtroDetalle || null,
      qrToken,
      payload.padeceEnfermedad || false,
      payload.enfermedadDetalle || null,
      payload.presentaAlergias || false,
      payload.alergiasDetalle || null,
      payload.tomaMedicamento || false,
      payload.medicamentoDetalle || null,
    ]
  );

  const newIns = mapInscripcion(result.rows[0]);

  // Si hay un monto pagado inicial, lo registramos en la tabla de pagos
  if (payload.montoPagado > 0) {
    const tipoPago = payload.estadoPago === 'pagado' ? 'pago_completo' : 'abono';
    await query(
      `INSERT INTO evento_pagos (inscripcion_id, monto, tipo, nota, registrado_por)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        newIns.id,
        payload.montoPagado,
        tipoPago,
        'Pago inicial en la inscripción',
        payload.registradoPor || 'Sistema'
      ]
    );
  }

  return newIns;
}

async function updateInscripcion(id, payload) {
  const result = await query(
    `UPDATE evento_inscripciones
     SET nombre_nino = $1, edad = $2, grupo = $3, responsable = $4, telefono_responsable = $5, 
         telefono_alternativo = $6,
         estado_pago = $7, monto_pagado = $8, asistio = $9,
         asistio_at = CASE WHEN $9 = TRUE THEN COALESCE(asistio_at, NOW()) ELSE NULL END,
         notas = $10,
         autorizacion_firmada = $11, firma_imagen = $12, firma_fecha = $13, autorizacion_fisica = $14,
         parentesco_responsable = $15, parentesco_otro_detalle = $16,
         padece_enfermedad = $17, enfermedad_detalle = $18,
         presenta_alergias = $19, alergias_detalle = $20,
         toma_medicamento = $21, medicamento_detalle = $22,
         nino_id = $24
     WHERE id = $23
     RETURNING *`,
    [
      payload.nombreNino,
      payload.edad,
      payload.grupo,
      payload.responsable,
      payload.telefonoResponsable,
      payload.telefonoAlternativo || null,
      payload.estadoPago,
      payload.montoPagado,
      payload.asistio,
      payload.notas,
      payload.autorizacionFirmada,
      payload.firmaImagen,
      payload.firmaFecha,
      payload.autorizacionFisica,
      payload.parentescoResponsable || null,
      payload.parentescoOtroDetalle || null,
      payload.padeceEnfermedad || false,
      payload.enfermedadDetalle || null,
      payload.presentaAlergias || false,
      payload.alergiasDetalle || null,
      payload.tomaMedicamento || false,
      payload.medicamentoDetalle || null,
      id,
      payload.ninoId || null,
    ]
  );
  return result.rows[0] ? mapInscripcion(result.rows[0]) : null;
}

async function updateInscripcionPayment(id, payload) {
  const result = await query(
    `UPDATE evento_inscripciones
     SET estado_pago = $1, monto_pagado = $2
     WHERE id = $3
     RETURNING *`,
    [payload.estadoPago, payload.montoPagado, id]
  );

  // Si el usuario edita directamente el pago, agregamos un registro en la bitácora
  if (payload.montoPagado > 0) {
    // Primero limpiamos historial previo si es que quieren sobrescribir totalmente,
    // o simplemente agregamos un registro explicativo para consistencia de auditoría:
    const tipoPago = payload.estadoPago === 'pagado' ? 'pago_completo' : 'abono';
    await query(
      `INSERT INTO evento_pagos (inscripcion_id, monto, tipo, nota, registrado_por)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        id,
        payload.montoPagado,
        tipoPago,
        'Actualización manual de pago',
        payload.registradoPor || 'Sistema'
      ]
    );
  }

  return result.rows[0] ? mapInscripcion(result.rows[0]) : null;
}

async function updateInscripcionAsistencia(id, asistio) {
  const result = await query(
    `UPDATE evento_inscripciones
     SET asistio = $1, asistio_at = CASE WHEN $1 = TRUE THEN COALESCE(asistio_at, NOW()) ELSE NULL END,
         retirado = FALSE, retirado_at = NULL
     WHERE id = $2 RETURNING *`,
    [asistio, id]
  );
  return result.rows[0] ? mapInscripcion(result.rows[0]) : null;
}

async function updateInscripcionRetiro(id) {
  const current = await getInscripcionById(id);
  if (!current) {
    return { error: "Inscripción no encontrada." };
  }
  if (!current.asistio) {
    return { error: "Este niño no ha sido marcado como presente (check-in de entrada). Debe hacer check-in antes de registrar el retiro." };
  }
  if (current.retirado) {
    return { alreadyRetirado: true, inscripcion: current, message: `Este niño ya fue retirado a las ${current.retiradoAt ? new Date(current.retiradoAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''}.` };
  }
  const result = await query(
    `UPDATE evento_inscripciones SET retirado = TRUE, retirado_at = NOW() WHERE id = $1 RETURNING *`,
    [id]
  );
  return { inscripcion: result.rows[0] ? mapInscripcion(result.rows[0]) : null };
}

async function deleteInscripcion(id) {
  const result = await query("DELETE FROM evento_inscripciones WHERE id = $1", [id]);
  return result.rowCount > 0;
}

async function getEventoSummary(eventoId) {
  const stats = await query(
    `SELECT
       COUNT(CASE WHEN estado_pago != 'cancelado' THEN 1 END)::int AS total_inscritos,
       SUM(CASE WHEN estado_pago = 'pagado' THEN 1 ELSE 0 END)::int AS pagados,
       SUM(CASE WHEN estado_pago = 'pendiente' THEN 1 ELSE 0 END)::int AS pendientes,
       SUM(CASE WHEN estado_pago = 'exonerado' THEN 1 ELSE 0 END)::int AS exonerados,
       SUM(CASE WHEN estado_pago = 'abono' THEN 1 ELSE 0 END)::int AS abonos,
       SUM(CASE WHEN estado_pago != 'cancelado' THEN monto_pagado ELSE 0 END)::decimal AS total_recaudado,
       SUM(CASE WHEN estado_pago != 'cancelado' AND asistio = TRUE THEN 1 ELSE 0 END)::int AS total_asistentes,
       SUM(CASE WHEN estado_pago != 'cancelado' AND retirado = TRUE THEN 1 ELSE 0 END)::int AS total_retirados
     FROM evento_inscripciones
     WHERE evento_id = $1`,
    [eventoId]
  );

  const evento = await getEventoById(eventoId);
  const row = stats.rows[0];

  return {
    totalInscritos: row.total_inscritos || 0,
    pagados: row.pagados || 0,
    pendientes: row.pendientes || 0,
    exonerados: row.exonerados || 0,
    abonos: row.abonos || 0,
    totalRecaudado: Number(row.total_recaudado || 0),
    totalAsistentes: row.total_asistentes || 0,
    totalRetirados: row.total_retirados || 0,
    totalEnElEvento: (row.total_asistentes || 0) - (row.total_retirados || 0),
    cuposLimite: evento?.cuposLimite || null,
    cuposDisponibles: evento?.cuposLimite ? Math.max(0, evento.cuposLimite - (row.total_inscritos || 0)) : null,
  };
}

async function getEventoDashboard(eventoId) {
  // Get basic summary
  const summary = await getEventoSummary(eventoId);
  const evento = await getEventoById(eventoId);
  
  // Get detailed payment breakdown
  const paymentStats = await query(
    `SELECT
       estado_pago,
       COUNT(*)::int as cantidad,
       SUM(monto_pagado)::decimal as total_monto
     FROM evento_inscripciones
     WHERE evento_id = $1 AND estado_pago != 'cancelado'
     GROUP BY estado_pago`,
    [eventoId]
  );

  // Get attendance breakdown (with retiro stats)
  const attendanceStats = await query(
    `SELECT
       SUM(CASE WHEN asistio = TRUE THEN 1 ELSE 0 END)::int as asistieron,
       SUM(CASE WHEN asistio = FALSE THEN 1 ELSE 0 END)::int as no_asistieron,
       SUM(CASE WHEN asistio IS NULL THEN 1 ELSE 0 END)::int as sin_marcar,
       SUM(CASE WHEN retirado = TRUE THEN 1 ELSE 0 END)::int as retirados,
       SUM(CASE WHEN asistio = TRUE AND (retirado = FALSE OR retirado IS NULL) THEN 1 ELSE 0 END)::int as en_el_evento
     FROM evento_inscripciones
     WHERE evento_id = $1 AND estado_pago != 'cancelado'`,
    [eventoId]
  );

  // Get group/aula breakdown
  const groupStats = await query(
    `SELECT
       COALESCE(grupo, 'Sin aula') as grupo,
       COUNT(*)::int as cantidad
     FROM evento_inscripciones
     WHERE evento_id = $1 AND estado_pago != 'cancelado'
     GROUP BY grupo
     ORDER BY cantidad DESC`,
    [eventoId]
  );

  // Calculate expected total
  const inversion = Number(evento?.inversion || 0);
  const cuposLimite = evento?.cuposLimite;
  const totalInscritos = summary.totalInscritos;
  const totalEsperado = totalInscritos * inversion;
  const totalRecaudado = summary.totalRecaudado;
  const saldoPendiente = totalEsperado - totalRecaudado;
  const metaInscritos = cuposLimite || totalInscritos;
  const faltanParaMeta = Math.max(0, metaInscritos - totalInscritos);

  // Build payment breakdown
  const porEstadoPago = {
    pendiente: 0,
    pagado: 0,
    abono: 0,
    exonerado: 0,
    cancelado: 0,
  };

  const montosPorEstado = {
    pendiente: 0,
    pagado: 0,
    abono: 0,
    exonerado: 0,
    cancelado: 0,
  };
  
  paymentStats.rows.forEach(row => {
    if (porEstadoPago.hasOwnProperty(row.estado_pago)) {
      porEstadoPago[row.estado_pago] = row.cantidad;
      montosPorEstado[row.estado_pago] = Number(row.total_monto || 0);
    }
  });

  // Get canceled count and monto separately
  const canceledStats = await query(
    `SELECT COUNT(*)::int as cancelados, COALESCE(SUM(monto_pagado), 0)::decimal as total_monto_cancelado FROM evento_inscripciones WHERE evento_id = $1 AND estado_pago = 'cancelado'`,
    [eventoId]
  );
  porEstadoPago.cancelado = canceledStats.rows[0]?.cancelados || 0;
  montosPorEstado.cancelado = Number(canceledStats.rows[0]?.total_monto_cancelado || 0);

  const attendance = attendanceStats.rows[0] || { asistieron: 0, no_asistieron: 0, sin_marcar: 0, retirados: 0, en_el_evento: 0 };
  const eventoFecha = evento?.fecha ? new Date(evento.fecha + 'T00:00:00') : null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const eventoYaPaso = eventoFecha && eventoFecha < hoy;
  const eventoEsHoy = eventoFecha && eventoFecha.getTime() === hoy.getTime();
  const mostrarAsistencia = eventoYaPaso || eventoEsHoy;

  return {
    ...summary,
    totalEsperado: Number(totalEsperado),
    saldoPendiente: Number(saldoPendiente),
    metaInscritos: Number(metaInscritos),
    faltanParaMeta: Number(faltanParaMeta),
    porEstadoPago,
    montosPorEstado,
    asistencia: {
      asistieron: Number(attendance.asistieron || 0),
      noAsistieron: mostrarAsistencia ? Number(attendance.no_asistieron || 0) : 0,
      sinMarcar: mostrarAsistencia ? Number(attendance.sin_marcar || 0) : totalInscritos,
      retirados: Number(attendance.retirados || 0),
      enElEvento: Number(attendance.en_el_evento || 0),
      eventoYaPaso,
      mostrarAsistencia,
    },
    porGrupo: groupStats.rows.map(row => ({
      grupo: row.grupo,
      cantidad: Number(row.cantidad),
    })),
  };
}

async function listInscripcionPagos(inscripcionId) {
  const result = await query(
    `SELECT * FROM evento_pagos WHERE inscripcion_id = $1 ORDER BY creado_en DESC`,
    [inscripcionId]
  );
  return result.rows.map(row => ({
    id: row.id,
    inscripcionId: row.inscripcion_id,
    monto: Number(row.monto),
    tipo: row.tipo,
    nota: row.nota,
    registradoPor: row.registrado_por,
    creadoEn: row.creado_en,
  }));
}

async function recalculateAndUpdatePaymentStatus(inscripcionId) {
  const pagos = await query(
    `SELECT * FROM evento_pagos WHERE inscripcion_id = $1`,
    [inscripcionId]
  );
  
  let totalPaid = 0;
  for (const pago of pagos.rows) {
    const amt = Number(pago.monto);
    if (pago.tipo === 'devolucion') {
      totalPaid -= amt;
    } else {
      totalPaid += amt;
    }
  }

  const insResult = await query(
    `SELECT i.*, e.inversion 
     FROM evento_inscripciones i 
     JOIN eventos e ON i.evento_id = e.id 
     WHERE i.id = $1`,
    [inscripcionId]
  );
  
  if (insResult.rows.length === 0) return null;
  const ins = insResult.rows[0];
  const inversion = Number(ins.inversion || 0);

  let newStatus = ins.estado_pago;
  if (ins.estado_pago !== 'cancelado') {
    if (totalPaid <= 0) {
      newStatus = ins.estado_pago === 'exonerado' ? 'exonerado' : 'pendiente';
    } else if (totalPaid > 0 && totalPaid < inversion) {
      newStatus = 'abono';
    } else if (totalPaid >= inversion) {
      newStatus = 'pagado';
    }
  }

  const updated = await query(
    `UPDATE evento_inscripciones 
     SET monto_pagado = $1, estado_pago = $2 
     WHERE id = $3 
     RETURNING *`,
    [totalPaid, newStatus, inscripcionId]
  );

  return mapInscripcion(updated.rows[0]);
}

async function createInscripcionPago(inscripcionId, payload) {
  const result = await query(
    `INSERT INTO evento_pagos (inscripcion_id, monto, tipo, nota, registrado_por)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [
      inscripcionId,
      payload.monto,
      payload.tipo,
      payload.nota || null,
      payload.registradoPor || null,
    ]
  );
  
  const updatedIns = await recalculateAndUpdatePaymentStatus(inscripcionId);
  return { pago: result.rows[0], inscripcion: updatedIns };
}

async function cancelInscripcion(inscripcionId, refundAmount, nota, registradoPor) {
  await query(
    `UPDATE evento_inscripciones 
     SET estado_pago = 'cancelado' 
     WHERE id = $1`,
    [inscripcionId]
  );

  if (refundAmount > 0) {
    await query(
      `INSERT INTO evento_pagos (inscripcion_id, monto, tipo, nota, registrado_por)
       VALUES ($1, $2, 'devolucion', $3, $4)`,
      [inscripcionId, refundAmount, nota || 'Devolución por cancelación', registradoPor]
    );
  }

  return await recalculateAndUpdatePaymentStatus(inscripcionId);
}

async function updateAutorizacionFisica(inscripcionId, autorizacionFisica) {
  const result = await query(
    `UPDATE evento_inscripciones 
     SET autorizacion_fisica = $1 
     WHERE id = $2 
     RETURNING *`,
    [autorizacionFisica, inscripcionId]
  );
  return result.rows[0] ? mapInscripcion(result.rows[0]) : null;
}

async function updateInscripcionDigital(id, payload) {
  const result = await query(
    `UPDATE evento_inscripciones
     SET autorizacion_firmada = $1, firma_imagen = $2, firma_fecha = $3
     WHERE id = $4
     RETURNING *`,
    [
      payload.autorizacionFirmada,
      payload.firmaImagen,
      payload.firmaFecha,
      id
    ]
  );
  return result.rows[0] ? mapInscripcion(result.rows[0]) : null;
}

module.exports = {
  pool,
  initializeDatabase,
  getUsers,
  getUserById,
  findUserById,
  findUserByEmail,
  createUser,
  updateUser,
  updateUserPassword,
  deleteUser,
  listMaestros,
  getMaestroById,
  createMaestro,
  updateMaestro,
  deleteMaestro,
  listServicios,
  getServicioById,
  createServicio,
  updateServicio,
  listNinos,
  getNinoById,
  createNino,
  updateNino,
  deleteNino,
  findNinoByNombre,
  partialUpdateNino,
  listStaff,
  getStaffById,
  createStaff,
  updateStaff,
  deleteStaff,
  listAttendances,
  listTeacherAttendances,
  upsertAttendance,
  upsertTeacherAttendance,
  closeAttendance,
  reopenAttendance,
  getAulasStatus,
  createReopenRequest,
  getReopenRequests,
  resolveReopenRequest,
  getDashboardSummary,
  getAttendanceReport,
  getAdvancedReports,
  listEventos,
  getEventoById,
  createEvento,
  updateEvento,
  deleteEvento,
  listInscripciones,
  getInscripcionById,
  createInscripcion,
  updateInscripcion,
  updateInscripcionPayment,
  updateInscripcionAsistencia,
  updateInscripcionRetiro,
  deleteInscripcion,
  getEventoSummary,
  getEventoDashboard,
  listInscripcionPagos,
  createInscripcionPago,
  cancelInscripcion,
  updateAutorizacionFisica,
  updateInscripcionDigital,
  isServiceExpired,
  query,
};


