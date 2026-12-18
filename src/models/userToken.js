const crypto = require('crypto');
const { DataTypes, Model, Op } = require('sequelize');

/**
 * UserToken — a link that was mailed (verify e-mail, reset password).
 * The raw token only exists in the mail; the table keeps its SHA-256.
 */
const PURPOSES = {
  verify_email: 24 * 60 * 60 * 1000, // 24 hours
  reset_password: 30 * 60 * 1000,    // 30 minutes
};

const hash = (raw) => crypto.createHash('sha256').update(String(raw)).digest('hex');

module.exports = (sequelize) => {
  class UserToken extends Model {
    /** a new link; the older unused links for the same purpose stop working */
    static async issue(userId, purpose) {
      if (!PURPOSES[purpose]) throw new Error(`unknown token purpose: ${purpose}`);
      const raw = crypto.randomBytes(32).toString('base64url');
      await UserToken.update(
        { used_at: new Date() },
        { where: { user_id: userId, purpose, used_at: null } }
      );
      await UserToken.create({
        user_id: userId,
        purpose,
        token_hash: hash(raw),
        expires_at: new Date(Date.now() + PURPOSES[purpose]),
      });
      return raw;
    }

    /** the token row if it exists, is for this purpose, not used and not expired */
    static async findValid(raw, purpose) {
      if (!raw || typeof raw !== 'string' || raw.length > 200) return null;
      return UserToken.findOne({
        where: {
          token_hash: hash(raw),
          purpose,
          used_at: null,
          expires_at: { [Op.gt]: new Date() },
        },
        include: [{ association: 'user' }],
      });
    }

    /** marks it used; false if someone else used it in the meantime */
    async consume(options = {}) {
      const [count] = await UserToken.update(
        { used_at: new Date() },
        { where: { id: this.id, used_at: null }, ...options }
      );
      return count === 1;
    }
  }

  UserToken.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      purpose: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [Object.keys(PURPOSES)] } },
      token_hash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      expires_at: { type: DataTypes.DATE, allowNull: false },
      used_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      modelName: 'user_token',
      tableName: 'user_tokens',
      underscored: true,
      timestamps: true,
    }
  );

  UserToken.PURPOSES = PURPOSES;
  UserToken.hash = hash;
  return UserToken;
};
