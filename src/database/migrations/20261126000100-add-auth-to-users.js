'use strict';

/**
 * Week 10 — who is this user and what may they do.
 * password_hash: bcrypt, never the password itself.
 * role: graduate | admin (see "Who may do what" in ddd.md).
 * Existing rows keep working: they have no password until they reset it.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'password_hash', {
      type: Sequelize.STRING(100),
      allowNull: true,
    });
    await queryInterface.addColumn('users', 'role', {
      type: Sequelize.STRING(20),
      allowNull: false,
      defaultValue: 'graduate',
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('graduate', 'admin'));"
    );
    await queryInterface.addIndex('users', ['role']);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;');
    await queryInterface.removeColumn('users', 'role');
    await queryInterface.removeColumn('users', 'password_hash');
  },
};
