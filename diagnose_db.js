const { Pool } = require('pg');
const { DATABASE_URL } = require('./backend/src/config');

async function diagnose() {
  const pool = new Pool({ connectionString: DATABASE_URL });
  try {
    const rolesRes = await pool.query('SELECT DISTINCT role FROM users');
    console.log('Roles in users table:', rolesRes.rows.map(r => `[${r.role}]`));

    const catalogRes = await pool.query('SELECT roles FROM system_catalogs WHERE id = 1');
    console.log('Roles in system_catalogs:', catalogRes.rows[0]?.roles);

    const supervisorUser = await pool.query("SELECT * FROM users WHERE role ILIKE '%supervisor%' LIMIT 1");
    if (supervisorUser.rows.length > 0) {
        console.log('Supervisor user sample:', JSON.stringify(supervisorUser.rows[0]));
    } else {
        console.log('No supervisor found with ILIKE');
    }
  } catch (err) {
    console.error('Diagnosis failed:', err.message);
  } finally {
    await pool.end();
  }
}

diagnose();
