// Used by sequelize-cli (migrations, seeders) AND by the app itself.
// Every value comes from the environment — no password is ever written here.
// On Render the database arrives as one DATABASE_URL; locally as DB_* keys.
require('dotenv').config();

const useSsl = process.env.DB_SSL === 'true';

const base = {
  dialect: 'postgres',
  logging: process.env.SQL_LOG === 'true' ? console.log : false,
  define: {
    underscored: true,   // created_at, user_id ... as written in ddd.md
    freezeTableName: false,
  },
  dialectOptions: useSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
  pool: { max: 10, min: 0, idle: 10000, acquire: 30000 },
};

const connection = process.env.DATABASE_URL
  ? { url: process.env.DATABASE_URL, use_env_variable: 'DATABASE_URL' }
  : {
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
  };

module.exports = {
  development: { ...base, ...connection },
  test: {
    ...base,
    ...connection,
    ...(process.env.DATABASE_URL ? {} : { database: process.env.DB_NAME_TEST || `${process.env.DB_NAME}_test` }),
  },
  production: { ...base, ...connection, logging: false },
};
