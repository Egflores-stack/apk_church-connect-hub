const { pool } = require("./backend/src/config/db");

async function checkUsers() {
  try {
    const res = await pool.query("SELECT email, role, estado FROM users");
    console.log("Users in DB:");
    console.log(res.rows);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

checkUsers();
