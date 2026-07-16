const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Servir archivos estáticos del frontend
app.use(express.static(path.join(__dirname)));

// Configuración de la base de datos (Dual: Turso Cloud / Local File)
const useTurso = !!process.env.TURSO_DATABASE_URL;
let dbClient = null;

if (useTurso) {
  console.log('Detectado entorno Turso. Conectando a SQLite en la nube...');
  const { createClient } = require('@libsql/client');
  dbClient = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN
  });
} else {
  console.log('Conectando a base de datos local SQLite (archivo)...');
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.join(__dirname, 'recetas.db');
  dbClient = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Error al abrir la base de datos local:', err.message);
    } else {
      console.log('Conectado a la base de datos SQLite local en:', dbPath);
    }
  });
}

// Inicializar la tabla en la base de datos
async function initializeDatabase() {
  const createTableQuery = `
    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      ingredients TEXT NOT NULL,
      instructions TEXT NOT NULL,
      prep_time TEXT,
      temperature TEXT,
      tip TEXT
    )
  `;

  if (useTurso) {
    try {
      await dbClient.execute(createTableQuery);
      console.log('Tabla "recipes" inicializada en Turso Cloud.');
    } catch (err) {
      console.error('Error al crear tabla en Turso:', err.message);
    }
  } else {
    dbClient.run(createTableQuery, (err) => {
      if (err) {
        console.error('Error al crear tabla local:', err.message);
      } else {
        console.log('Tabla "recipes" inicializada localmente en recetas.db.');
      }
    });
  }
}
initializeDatabase();

// --- Rutas del API ---

// 1. Obtener todas las recetas
app.get('/api/recipes', async (req, res) => {
  if (useTurso) {
    try {
      const result = await dbClient.execute('SELECT * FROM recipes ORDER BY id DESC');
      res.json(result.rows);
    } catch (err) {
      console.error('Error al leer de Turso:', err.message);
      res.status(500).json({ error: err.message });
    }
  } else {
    dbClient.all('SELECT * FROM recipes ORDER BY id DESC', [], (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.json(rows);
    });
  }
});

// 2. Agregar una nueva receta
app.post('/api/recipes', async (req, res) => {
  const { title, ingredients, instructions, prep_time, temperature, tip } = req.body;
  
  if (!title || !ingredients || !instructions) {
    res.status(400).json({ error: 'Título, ingredientes e instrucciones son requeridos.' });
    return;
  }

  const sql = `
    INSERT INTO recipes (title, ingredients, instructions, prep_time, temperature, tip)
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  const params = [title, ingredients, instructions, prep_time || '', temperature || '', tip || ''];

  if (useTurso) {
    try {
      const result = await dbClient.execute({ sql, args: params });
      res.status(201).json({
        id: Number(result.lastInsertRowid),
        title,
        ingredients,
        instructions,
        prep_time,
        temperature,
        tip
      });
    } catch (err) {
      console.error('Error al escribir en Turso:', err.message);
      res.status(500).json({ error: err.message });
    }
  } else {
    dbClient.run(sql, params, function (err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      res.status(201).json({
        id: this.lastID,
        title,
        ingredients,
        instructions,
        prep_time,
        temperature,
        tip
      });
    });
  }
});

// 3. Eliminar una receta
app.delete('/api/recipes/:id', async (req, res) => {
  const { id } = req.params;

  if (useTurso) {
    try {
      const result = await dbClient.execute({
        sql: 'DELETE FROM recipes WHERE id = ?',
        args: [id]
      });
      if (result.rowsAffected === 0) {
        res.status(404).json({ message: 'Receta no encontrada' });
        return;
      }
      res.json({ message: 'Receta eliminada correctamente', id: parseInt(id) });
    } catch (err) {
      console.error('Error al borrar en Turso:', err.message);
      res.status(500).json({ error: err.message });
    }
  } else {
    dbClient.run('DELETE FROM recipes WHERE id = ?', id, function (err) {
      if (err) {
        res.status(500).json({ error: err.message });
        return;
      }
      if (this.changes === 0) {
        res.status(404).json({ message: 'Receta no encontrada' });
        return;
      }
      res.json({ message: 'Receta eliminada correctamente', id: parseInt(id) });
    });
  }
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`Servidor de recetas corriendo en http://localhost:${PORT}`);
});
