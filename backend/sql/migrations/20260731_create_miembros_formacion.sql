CREATE TABLE IF NOT EXISTS miembros_formacion (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    telefono VARCHAR(30) NOT NULL,
    email VARCHAR(150),
    fecha_nacimiento DATE NOT NULL,
    genero VARCHAR(20) DEFAULT 'Varon',
    fecha_registro TIMESTAMP NOT NULL DEFAULT NOW(),
    estado VARCHAR(20) NOT NULL DEFAULT 'activo'
);
