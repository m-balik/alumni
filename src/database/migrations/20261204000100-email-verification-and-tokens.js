'use strict';

/**
 * Week 11 — e-mail verification and password reset.
 * users.email_verified_at: NULL until the link in the welcome mail is opened.
 *   Accounts that existed before this migration are treated as verified.
 * user_tokens: one row per link that was mailed. Only the SHA-256 of the token is stored,
 *   so a leaked database does not leak working links. Single use (used_at), short life (expires_at).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'email_verified_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });
    await queryInterface.sequelize.query('UPDATE users SET email_verified_at = NOW() WHERE email_verified_at IS NULL;');

    await queryInterface.createTable('user_tokens', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      purpose: { type: Sequelize.STRING(20), allowNull: false },
      token_hash: { type: Sequelize.STRING(64), allowNull: false, unique: true },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      used_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE user_tokens ADD CONSTRAINT user_tokens_purpose_check CHECK (purpose IN ('verify_email', 'reset_password'));"
    );
    await queryInterface.addIndex('user_tokens', ['user_id', 'purpose']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('user_tokens');
    await queryInterface.removeColumn('users', 'email_verified_at');
  },
};
