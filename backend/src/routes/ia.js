const { query } = require("../db");
const { sendJson, sendError, readJsonBody } = require("../http");

async function callNvidia(prompt) {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    console.warn("[IA] NVIDIA_API_KEY no configurado.");
    return null;
  }

  const url = process.env.NVIDIA_API_URL || "https://integrate.api.nvidia.com/v1/chat/completions";
  const model = process.env.NVIDIA_MODEL || "minimaxai/minimax-m3";
  const timeoutMs = Number(process.env.NVIDIA_TIMEOUT_MS || 120000);

  console.log(`[IA] Llamando a NVIDIA con modelo ${model} (timeout: ${timeoutMs}ms)...`);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: model,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 1024,
        temperature: 0.7
      }),
      signal: controller.signal
    });
  } catch (fetchError) {
    clearTimeout(timeout);
    if (fetchError.name === 'AbortError') {
      console.error(`[IA] Timeout agotado (${timeoutMs}ms) llamando a NVIDIA API.`);
      throw new Error(`La API de NVIDIA no respondió en ${timeoutMs / 1000} segundos.`);
    }
    throw fetchError;
  }
  clearTimeout(timeout);

  if (!response.ok) {
    const errText = await response.text();
    console.error(`[IA] Error de NVIDIA API (${response.status}):`, errText);
    throw new Error(`Error de NVIDIA API: ${response.status} - ${errText}`);
  }

  const result = await response.json();
  if (!result.choices || !result.choices[0] || !result.choices[0].message) {
    console.error("[IA] Estructura de respuesta de NVIDIA inesperada:", JSON.stringify(result));
    throw new Error("Respuesta inválida de la API de NVIDIA.");
  }

  return result.choices[0].message.content;
}

function calcularPrediccionLocal(historyData, notaAdicional) {
  const promedios = {};
  historyData.forEach(row => {
    if (!promedios[row.grupo]) promedios[row.grupo] = [];
    promedios[row.grupo].push(row.presentes);
  });

  let totalEsperado = 0;
  let analisisAulas = [];
  for (const [grupo, valores] of Object.entries(promedios)) {
    const sum = valores.reduce((a, b) => a + b, 0);
    const avg = Math.round(sum / valores.length);
    totalEsperado += avg;
    analisisAulas.push(`- **Aula ${grupo}**: Se espera una asistencia de aproximadamente **${avg} niños** (basado en el promedio de los últimos ${valores.length} servicios).`);
  }

  const nota = notaAdicional
    ? `\n\n${notaAdicional}`
    : "\n\n*Nota: Esta predicción se estimó usando el promedio histórico local del sistema debido a que no se ha configurado la API Key de NVIDIA.*";

  return `### Predicción de Asistencia IA

Basándome en los datos históricos recientes de este servicio, se proyecta una asistencia estimada de **${totalEsperado} niños** en el próximo servicio.

**Análisis de tendencia por Aula:**
${analisisAulas.length > 0 ? analisisAulas.join("\n") : "No hay suficientes registros históricos por aula para el análisis detallado."}${nota}`;
}

async function handlePrediccionAsistencia(req, res) {
  try {
    const isPost = req.method === "POST";
    let message = null;
    let history = null;
    let historyData = null;

    if (isPost) {
      const body = await readJsonBody(req);
      message = body.message;
      history = body.history;
      historyData = body.historyData;
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    let servicioId = url.searchParams.get("servicioId");

    // Si no se provee servicioId, buscar el más reciente en asistencias
    if (!servicioId) {
      const recentService = await query(
        `SELECT servicio_id FROM asistencias ORDER BY fecha DESC, creado_en DESC LIMIT 1`
      );
      if (recentService.rows.length > 0) {
        servicioId = recentService.rows[0].servicio_id;
      }
    }

    if (!servicioId) {
      // Intentar buscar cualquier servicio activo como fallback
      const activeServices = await query(`SELECT id FROM servicios WHERE estado = 'activo' LIMIT 1`);
      if (activeServices.rows.length > 0) {
        servicioId = activeServices.rows[0].id;
      }
    }

    if (!historyData && servicioId) {
      // Consultar el historial de asistencia de los últimos 4 servicios de este tipo
      const datesRes = await query(
        `SELECT DISTINCT fecha FROM asistencias WHERE servicio_id = $1 ORDER BY fecha DESC LIMIT 4`,
        [servicioId]
      );

      if (datesRes.rows.length > 0) {
        const targetDates = datesRes.rows.map(r => r.fecha);

        // Obtener los datos completos
        const dataRes = await query(
          `SELECT a.fecha::text as fecha, n.grupo, COUNT(*)::int as presentes
           FROM asistencias a
           JOIN ninos n ON n.id = a.nino_id
           WHERE a.servicio_id = $1 AND a.presente = TRUE AND a.fecha = ANY($2)
           GROUP BY a.fecha, n.grupo
           ORDER BY a.fecha DESC, n.grupo ASC`,
          [servicioId, targetDates]
        );

        historyData = dataRes.rows;
      }
    }

    if (!historyData || historyData.length === 0) {
      return sendJson(res, 200, {
        prediccion: "No hay datos de asistencia histórica para este servicio para realizar la predicción.",
        historyData: []
      });
    }

    let prediccion;
    const apiKey = process.env.NVIDIA_API_KEY;

    if (isPost) {
      // Ajuste solicitado por el usuario
      if (!apiKey) {
        prediccion = `### Predicción Ajustada (Modo Demo - Sin API Key)

[Ajuste solicitado por el usuario: "${message}"]

Basándome en los datos históricos originales:
- Total de registros: ${historyData.length}

*Nota: En el modo Demo local, no se puede procesar el ajuste interactivo con inteligencia artificial avanzada porque no se ha configurado la API Key de NVIDIA. Sin embargo, en producción la IA recalculará las tendencias considerando tu factor adicional: "${message}".*`;
      } else {
        const historyContext = buildHistoryContext(history);
        const prompt = `Eres el Asistente IA del sistema LIDERA. El usuario está interactuando para ajustar una predicción de asistencia del ministerio de niños.
Datos históricos de asistencia: ${JSON.stringify(historyData)}.

${historyContext}El usuario solicita el siguiente ajuste o hace la siguiente pregunta de seguimiento: "${message}".

Responde en español de forma amigable y profesional. Recalcula o ajusta la predicción según lo solicitado por el usuario de forma coherente con los datos históricos y la conversación previa. Muestra el total esperado y un análisis de las aulas utilizando formato markdown (tablas si es apropiado, negritas, viñetas).`;
        try {
          prediccion = await callNvidia(prompt);
        } catch (nvidiaError) {
          console.error("[IA - prediccion] Error en llamada NVIDIA (POST), usando fallback local:", nvidiaError.message);
          prediccion = calcularPrediccionLocal(historyData, `(Fallo la conexión con IA avanzada. Predicción calculada con datos históricos locales. Ajuste solicitado: "${message}")`);
        }
      }
    } else {
      // Predicción inicial (GET)
      if (!apiKey) {
        prediccion = calcularPrediccionLocal(historyData);
      } else {
        const prompt = `Basándote en estos datos históricos de asistencia del ministerio de niños, predice cuántos niños llegarán al próximo servicio por aula. Datos: ${JSON.stringify(historyData)}. Responde en español con un análisis breve por aula y el total esperado. Utiliza formato markdown (tablas, listas, negritas) para presentarlo de manera limpia.`;
        try {
          prediccion = await callNvidia(prompt);
        } catch (nvidiaError) {
          console.error("[IA - prediccion] Error en llamada NVIDIA (GET), usando fallback local:", nvidiaError.message);
          prediccion = calcularPrediccionLocal(historyData, "(Fallo la conexión con IA avanzada. Predicción calculada con datos históricos locales.)");
        }
      }
    }

    sendJson(res, 200, { prediccion, historyData });
  } catch (error) {
    console.error("[IA - prediccion]", error);
    sendError(res, 500, "Error al generar predicción de asistencia con IA.", {
      operation: "handlePrediccionAsistencia",
      detail: error.message
    });
  }
}

async function handleResumenServicio(req, res) {
  try {
    const { servicioId, fecha } = await readJsonBody(req);

    if (!servicioId || !fecha) {
      return sendError(res, 400, "servicioId y fecha son requeridos.", {
        operation: "handleResumenServicio"
      });
    }

    // 1. Obtener niños presentes por aula para este servicio
    const currentChildrenRes = await query(
      `SELECT n.grupo as aula, COUNT(*)::int as presentes
       FROM asistencias a
       JOIN ninos n ON n.id = a.nino_id
       WHERE a.fecha = $1 AND a.servicio_id = $2 AND a.presente = TRUE
       GROUP BY n.grupo
       ORDER BY n.grupo ASC`,
      [fecha, servicioId]
    );
    const currentChildren = currentChildrenRes.rows;
    const totalCurrentChildren = currentChildren.reduce((sum, r) => sum + r.presentes, 0);

    // 2. Obtener maestros presentes
    const currentTeachersRes = await query(
      `SELECT COUNT(*)::int as presentes
       FROM asistencias_maestros
       WHERE fecha = $1 AND servicio_id = $2 AND presente = TRUE`,
      [fecha, servicioId]
    );
    const totalCurrentTeachers = currentTeachersRes.rows[0]?.presentes || 0;

    // 3. Buscar fecha del servicio anterior del mismo tipo
    const prevDateRes = await query(
      `SELECT DISTINCT fecha::text
       FROM asistencias
       WHERE servicio_id = $1 AND fecha < $2
       ORDER BY fecha DESC
       LIMIT 1`,
      [servicioId, fecha]
    );

    let prevData = null;
    if (prevDateRes.rows.length > 0) {
      const prevDate = prevDateRes.rows[0].fecha;

      // Niños del servicio anterior
      const prevChildrenRes = await query(
        `SELECT COUNT(*)::int as presentes
         FROM asistencias
         WHERE fecha = $1 AND servicio_id = $2 AND presente = TRUE`,
        [prevDate, servicioId]
      );
      const totalPrevChildren = prevChildrenRes.rows[0]?.presentes || 0;

      // Maestros del servicio anterior
      const prevTeachersRes = await query(
        `SELECT COUNT(*)::int as presentes
         FROM asistencias_maestros
         WHERE fecha = $1 AND servicio_id = $2 AND presente = TRUE`,
        [prevDate, servicioId]
      );
      const totalPrevTeachers = prevTeachersRes.rows[0]?.presentes || 0;

      prevData = {
        fecha: prevDate,
        totalNinos: totalPrevChildren,
        totalMaestros: totalPrevTeachers
      };
    }

    const serviceInfoRes = await query(`SELECT nombre FROM servicios WHERE id = $1`, [servicioId]);
    const serviceName = serviceInfoRes.rows[0]?.nombre || `Servicio #${servicioId}`;

    let resumen;
    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
      const mayorAula = currentChildren.reduce((max, r) => r.presentes > max.presentes ? r : max, { aula: "S/D", presentes: 0 });
      const menorAula = currentChildren.reduce((min, r) => r.presentes < min.presentes ? r : min, { aula: "S/D", presentes: 99999 });

      let comparacionTexto = "";
      if (prevData) {
        const diff = totalCurrentChildren - prevData.totalNinos;
        if (diff > 0) {
          comparacionTexto = `Esto representa un incremento de **${diff} niños** en comparación con el servicio anterior del ${prevData.fecha} (${prevData.totalNinos} niños).`;
        } else if (diff < 0) {
          comparacionTexto = `Esto representa una disminución de **${Math.abs(diff)} niños** en comparación con el servicio anterior del ${prevData.fecha} (${prevData.totalNinos} niños).`;
        } else {
          comparacionTexto = `La asistencia se mantuvo igual en comparación con el servicio anterior del ${prevData.fecha} (${prevData.totalNinos} niños).`;
        }
      } else {
        comparacionTexto = "No se disponen de datos del servicio anterior para realizar una comparación directa.";
      }

      resumen = `**Resumen Ejecutivo del Servicio**

El servicio **${serviceName}** del **${fecha}** se completó con éxito, registrando un total de **${totalCurrentChildren} niños presentes** y **${totalCurrentTeachers} maestros presentes**.

**Puntos Clave:**
- **Comparativa:** ${comparacionTexto}
- **Aula con Mayor Asistencia:** Aula **${mayorAula.aula}** con **${mayorAula.presentes} niños**.
- **Aula con Menor Asistencia:** Aula **${menorAula.aula === "S/D" || menorAula.presentes === 99999 ? "Ninguna" : menorAula.aula}** con **${menorAula.presentes === 99999 ? 0 : menorAula.presentes} niños**.

**Observación Positiva:**
¡Excelente labor de todo el equipo de maestros y personal de apoyo! El servicio se desarrolló en un ambiente lleno de entusiasmo, orden y excelente participación de los niños en las actividades dinámicas y de aprendizaje.

*Nota: Este resumen se generó automáticamente utilizando las estadísticas locales debido a que la API Key de NVIDIA no está configurada en el servidor.*`;
    } else {
      const datos = {
        servicio: serviceName,
        fecha: fecha,
        datosActuales: {
          totalNinos: totalCurrentChildren,
          totalMaestros: totalCurrentTeachers,
          ninosPorAula: currentChildren
        },
        servicioAnterior: prevData
      };

      const prompt = `Genera un resumen ejecutivo en español del siguiente servicio del ministerio de niños: ${JSON.stringify(datos)}. Incluye: total de asistencia, comparativa con el servicio anterior, aula con mayor y menor asistencia, y una observación positiva.`;
      resumen = await callNvidia(prompt);
    }

    // Guardar o actualizar en base de datos
    await query(
      `INSERT INTO servicio_resumenes_ia (fecha, servicio_id, resumen)
       VALUES ($1, $2, $3)
       ON CONFLICT (fecha, servicio_id)
       DO UPDATE SET resumen = EXCLUDED.resumen, creado_en = NOW()`,
      [fecha, servicioId, resumen]
    );

    sendJson(res, 200, { resumen });
  } catch (error) {
    console.error("[IA - resumen-servicio]", error);
    sendError(res, 500, "Error al generar resumen inteligente del servicio.", {
      operation: "handleResumenServicio",
      detail: error.message
    });
  }
}

function buildHistoryContext(history) {
  if (!history || !Array.isArray(history) || history.length === 0) {
    return "";
  }
  // Tomar los últimos 6 mensajes (usuario + asistente)
  const recentHistory = history.slice(-6);
  return "Historial reciente de la conversación para contexto:\n" +
    recentHistory.map(m => `${m.sender === 'user' ? 'Usuario' : 'Asistente'}: ${m.text}`).join("\n") + "\n\n";
}

async function handleIaChat(req, res) {
  try {
    const { message, history } = await readJsonBody(req);

    if (!message || typeof message !== "string" || !message.trim()) {
      return sendError(res, 400, "El mensaje es requerido.", {
        operation: "handleIaChat"
      });
    }

    const question = message.trim();
    const historyContext = buildHistoryContext(history);

    // 1. Traducir pregunta a SQL usando NVIDIA LLM
    const systemPromptSql = `
Eres un traductor de lenguaje natural a SQL especializado en PostgreSQL para la base de datos del ministerio de niños LIDERA.
La fecha y hora actual de la consulta es: ${new Date().toISOString()} (Hoy es ${new Date().toLocaleDateString('es-ES', { weekday: 'long' })}).

Esquema de las tablas de la base de datos:
1. ninos (id, nombre, fecha_nacimiento, genero, grupo, grupo_trabajo, estado, creado_en)
   - grupo es el aula (valores: '3-6', '7-9', '10-12').
   - genero puede ser 'Varon' o 'Mujer'.
   - estado es 'activo' o 'inactivo'.
2. maestros (id, nombre, telefono, email, fecha_cumpleanos, genero, grupo, grupo_trabajo, turno, estado, creado_en)
   - grupo es el aula asignada (valores: '3-6', '7-9', '10-12').
   - estado es 'activo' o 'inactivo'.
3. asistencias (id, fecha, turno, grupo_trabajo, nino_id, maestro_id, presente, maestro_presente, servicio_id, cerrada, justificacion, registrado_por, creado_en, reabierta_manualmente)
   - presente es BOOLEAN (TRUE para asistió, FALSE para inasistencia/pendiente).
4. asistencias_maestros (id, fecha, turno, grupo_trabajo, maestro_id, presente, servicio_id, cerrada, justificacion, registrado_por, creado_en, reabierta_manualmente)
   - presente es BOOLEAN (TRUE para asistió, FALSE para inasistencia/pendiente).
5. servicios (id, nombre, dia_semana, hora, tipo, fecha_especial, duracion_minutos, estado, creado_en)
6. staff (id, nombre, telefono, email, fecha_cumpleanos, genero, cargo, grupo, estado, creado_en)
7. asistencias_staff (id, fecha, turno, staff_id, presente, registrado_por, creado_en, servicio_id)

Instrucciones para generar SQL:
- Responde ÚNICAMENTE con la consulta SQL de tipo SELECT válida para PostgreSQL.
- NO incluyas ninguna explicación, ni bloques de código markdown (\`\`\`sql ... \`\`\`), ni saltos de línea adicionales. Solo el texto SQL crudo.
- El SQL debe ser estrictamente de solo lectura (SELECT). No uses INSERT, UPDATE, DELETE, DROP, ALTER, ni TRUNCATE.
- Si el usuario pregunta por inasistencias o faltas de maestros, busca en asistencias_maestros donde presente = FALSE.
- Si pregunta por niños del aula '7-9' que asistieron en junio, puedes filtrar por ninos.grupo = '7-9' y asistencias.presente = TRUE y asistencias.fecha en junio: DATE_PART('month', asistencias.fecha) = 6 o TO_CHAR(asistencias.fecha, 'YYYY-MM') = '2026-06'.
- Si pregunta por maestro que faltó más este mes, puedes contar registros en asistencias_maestros donde presente = FALSE agrupado por maestro_id y ordenado desc.
- Si pregunta por el domingo con más asistencia, puedes contar asistencias con presente = TRUE agrupado por fecha donde EXTRACT(DOW FROM fecha) = 0 o TO_CHAR(fecha, 'DY') o similar y ordenar desc limite 1.
- Si pregunta por cuántos niños nuevos se registraron este mes, usa la fecha de creado_en de la tabla ninos.

${historyContext}Pregunta del usuario (o seguimiento): "${question}"
SQL:`;

    let generatedSql;
    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
      // Reglas heurísticas simples para modo Demo local si la LLM no está disponible
      const msg = question.toLowerCase();
      const noAsistieronMatch = msg.match(/(?:no\s+asistieron|inasistencia|faltaron)/i);
      const rangeMatch = msg.match(/(?:entre\s+el\s+|del\s+)(\d+)\s+(?:y\s+el\s+|al\s+)(\d+)\s+de\s+(\w+)/i);
      const monthOnlyMatch = msg.match(/(?:en\s+|de\s+)(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/i);

      if (noAsistieronMatch && rangeMatch) {
        const startDay = rangeMatch[1];
        const endDay = rangeMatch[2];
        const monthName = rangeMatch[3];
        const meses = {
          enero: "01", febrero: "02", marzo: "03", abril: "04", mayo: "05", junio: "06",
          julio: "07", agosto: "08", septiembre: "09", octubre: "10", noviembre: "11", diciembre: "12"
        };
        const monthNum = meses[monthName.toLowerCase()] || "07";
        const startDate = `2026-${monthNum}-${startDay.padStart(2, '0')}`;
        const endDate = `2026-${monthNum}-${endDay.padStart(2, '0')}`;
        generatedSql = `SELECT DISTINCT n.nombre, n.grupo FROM asistencias a JOIN ninos n ON n.id = a.nino_id WHERE a.presente = FALSE AND a.fecha BETWEEN '${startDate}' AND '${endDate}' ORDER BY n.nombre;`;
      } else if (noAsistieronMatch && monthOnlyMatch) {
        const monthName = monthOnlyMatch[1];
        const meses = {
          enero: "01", febrero: "02", marzo: "03", abril: "04", mayo: "05", junio: "06",
          julio: "07", agosto: "08", septiembre: "09", octubre: "10", noviembre: "11", diciembre: "12"
        };
        const monthNum = meses[monthName.toLowerCase()] || "07";
        generatedSql = `SELECT DISTINCT n.nombre, n.grupo FROM asistencias a JOIN ninos n ON n.id = a.nino_id WHERE a.presente = FALSE AND EXTRACT(MONTH FROM a.fecha) = ${parseInt(monthNum)} AND EXTRACT(YEAR FROM a.fecha) = 2026 ORDER BY n.nombre;`;
      } else if (msg.includes("aula 7-9") && msg.includes("junio")) {
        generatedSql = `SELECT n.nombre, a.fecha, a.presente FROM asistencias a JOIN ninos n ON n.id = a.nino_id WHERE n.grupo = '7-9' AND a.presente = TRUE AND EXTRACT(MONTH FROM a.fecha) = 6 ORDER BY a.fecha DESC;`;
      } else if (msg.includes("maestro") && (msg.includes("faltó") || msg.includes("falto"))) {
        generatedSql = `SELECT m.nombre, COUNT(*)::int as faltas FROM asistencias_maestros am JOIN maestros m ON m.id = am.maestro_id WHERE am.presente = FALSE GROUP BY m.nombre ORDER BY faltas DESC LIMIT 1;`;
      } else if (msg.includes("domingo") && msg.includes("asistencia")) {
        generatedSql = `SELECT fecha::text, COUNT(*)::int as total FROM asistencias WHERE presente = TRUE AND EXTRACT(DOW FROM fecha) = 0 GROUP BY fecha ORDER BY total DESC LIMIT 1;`;
      } else if (msg.includes("nuevos") || msg.includes("registraron")) {
        generatedSql = `SELECT COUNT(*)::int as nuevos_ninos FROM ninos WHERE estado = 'activo' AND creado_en >= DATE_TRUNC('month', CURRENT_DATE);`;
      } else {
        // Fallback genérico a una consulta segura para que siempre funcione
        generatedSql = `SELECT (SELECT COUNT(*)::int FROM ninos WHERE estado = 'activo') as total_ninos_activos, (SELECT COUNT(*)::int FROM maestros WHERE estado = 'activo') as total_maestros_activos;`;
      }
    } else {
      let responseSql = await callNvidia(systemPromptSql);
      generatedSql = responseSql.replace(/```sql/gi, "").replace(/```/g, "").trim();
    }

    console.log(`[IA - Chat] SQL Generado: "${generatedSql}"`);

    // Validar seguridad del SQL generado
    const upperSql = generatedSql.toUpperCase();
    const isSelect = upperSql.startsWith("SELECT");
    const containsDestructive = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|REPLACE|GRANT|REVOKE)\b/i.test(upperSql);

    if (!isSelect || containsDestructive) {
      console.warn("[IA - Chat] SQL generado rechazado por seguridad:", generatedSql);
      return sendJson(res, 200, {
        response: "Lo siento, no pude formular una consulta segura y precisa para responder a tu pregunta sobre la base de datos."
      });
    }

    let queryResults = [];
    let queryError = null;
    try {
      const dbRes = await query(generatedSql);
      queryResults = dbRes.rows;
    } catch (err) {
      console.error("[IA - Chat] Error ejecutando SQL generado:", err);
      queryError = err.message;
    }

    let answer;
    if (!apiKey) {
      if (queryError) {
        answer = `Ocurrió un error al procesar tu consulta en la base de datos local: ${queryError}`;
      } else if (queryResults.length === 0) {
        answer = "He consultado la base de datos pero no se encontró ningún registro que coincida con tu pregunta en este momento.";
      } else {
        // Formatear los resultados locales de manera amigable
        const rowsText = queryResults.map((row, idx) => {
          const cols = Object.entries(row).map(([k, v]) => `**${k}**: ${v}`).join(", ");
          return `${idx + 1}. ${cols}`;
        }).join("\n");

        answer = `¡Hola! He consultado directamente la base de datos de LIDERA para darte la información exacta.

**Consulta PostgreSQL ejecutada automáticamente:**
\`\`\`sql
${generatedSql}
\`\`\`

**Resultados obtenidos:**
${rowsText}

*Nota: Esta respuesta fue formateada automáticamente a partir de datos reales de tu base de datos local debido a que la API Key de NVIDIA no está configurada.*`;
      }
    } else {
      const systemPromptResponse = `
Eres el Asistente del sistema LIDERA para un ministerio de niños de una iglesia.
El usuario te ha hecho la siguiente pregunta sobre la base de datos: "${question}".

${historyContext}Para responder de forma exacta y basada en la realidad, el sistema tradujo su pregunta a SQL y la ejecutó en la base de datos.
Consulta SQL ejecutada: "${generatedSql}"
${queryError ? `Error al ejecutar la consulta: ${queryError}` : `Resultados obtenidos en formato JSON: ${JSON.stringify(queryResults)}`}

Instrucciones:
- Genera una respuesta amigable, clara, precisa y directa en español que responda a la pregunta original o de seguimiento del usuario usando los datos provistos y el contexto de la conversación.
- No muestres la consulta SQL ni los datos JSON crudos al usuario a menos que te lo pida explícitamente, pero puedes citar los números y nombres específicos con total confianza.
- Si hubo un error en la consulta o el resultado está vacío, explica de manera amable que no se encontraron registros que coincidan o que no tienes suficiente información para responder a esa pregunta exacta en este momento.
- Ten en cuenta el historial de mensajes anterior para comprender a qué se refieren las palabras de seguimiento como "otro", "el segundo", "el maestro que faltó", etc., y mantén la coherencia de la conversación.
`;
      answer = await callNvidia(systemPromptResponse);
    }

    sendJson(res, 200, { response: answer });
  } catch (error) {
    console.error("[IA - chat]", error);
    sendError(res, 500, "Error al procesar la consulta con el Asistente.", {
      operation: "handleIaChat",
      detail: error.message
    });
  }
}

module.exports = {
  handlePrediccionAsistencia,
  handleResumenServicio,
  handleIaChat,
  callNvidia
};
