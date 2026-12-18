const bcrypt = require('bcryptjs');
const { DataTypes, Model, Op, UniqueConstraintError, ForeignKeyConstraintError } = require('sequelize');
const { ValidationFailed, Conflict, isForeignKeyError, isUniqueError } = require('../middleware/errors');
const rules = require('../validation/rules');
const settings = require('../config/settings');

/**
 * User — "an alumnus is a user who graduated".
 * Being an alumnus is a field (is_alumni, graduation_year), not a separate list.
 * role decides what the user may do (ddd.md, "Who may do what").
 *
 * The rules live in src/validation/rules.js, once. The model runs them,
 * the controller only turns a refusal into a status code.
 */

// compared against when the e-mail is unknown, so both failures take the same time
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const conflictOnDuplicate = (err) => {
  if (err instanceof UniqueConstraintError || isUniqueError(err)) {
    return new Conflict('A user with this email already exists');
  }
  return err;
};

module.exports = (sequelize) => {
  class User extends Model {
    /* ---------- reading ---------- */

    static async all({ q } = {}) {
      const where = {};
      if (q && String(q).trim()) {
        const like = `%${String(q).trim()}%`;
        where[Op.or] = [
          { name: { [Op.iLike]: like } },
          { email: { [Op.iLike]: like } },
          { department: { [Op.iLike]: like } },
        ];
      }
      return User.findAll({ where, order: [['id', 'ASC']] });
    }

    static async oneById(id) {
      const numericId = Number(id); // the id in the path is text — make it a number first
      if (!Number.isInteger(numericId)) return null;
      return User.findByPk(numericId);
    }

    static async oneByEmail(email) {
      if (typeof email !== 'string') return null;
      return User.findOne({ where: { email: email.trim().toLowerCase() } });
    }

    /** the user plus their job postings — one answer, two tables (LEFT JOIN) */
    static async oneWithJobs(id) {
      const numericId = Number(id);
      if (!Number.isInteger(numericId)) return null;
      return User.findByPk(numericId, {
        include: [{ association: 'jobs', required: false }],
        order: [[{ model: sequelize.models.job_posting, as: 'jobs' }, 'id', 'ASC']],
      });
    }

    static async count_() {
      const [total, alumni, admins] = await Promise.all([
        User.count(),
        User.count({ where: { is_alumni: true } }),
        User.count({ where: { role: 'admin' } }),
      ]);
      return { total, alumni, admins };
    }

    /* ---------- writing ---------- */

    /**
     * Sign-up. The role never comes from the body: only an admin may pass `role`.
     * `verified: true` is for seeds and the admin bootstrap only.
     */
    static async register(data = {}, { role = 'graduate', verified = false } = {}) {
      const fields = rules.user(data, { withPassword: true });
      if (Object.keys(fields).length) throw new ValidationFailed(fields);
      const passwordHash = await User.hashPassword(data.password);
      try {
        return await User.create({
          ...User.pick_(data),
          password_hash: passwordHash,
          role: rules.ROLES.includes(role) ? role : 'graduate',
          email_verified_at: verified ? new Date() : null,
        });
      } catch (err) {
        throw conflictOnDuplicate(err);
      }
    }

    /** PATCH: changes only the fields that were sent. `allowRole` only for admins. */
    static async update_(id, data = {}, { allowRole = false, partial = true } = {}) {
      const user = await User.oneById(id);
      if (!user) return null;
      const fields = rules.user(data, { partial });
      if (allowRole && data.role !== undefined && !rules.ROLES.includes(data.role)) {
        fields.role = `role must be one of: ${rules.ROLES.join(', ')}`;
      }
      if (Object.keys(fields).length) throw new ValidationFailed(fields);
      const patch = User.pick_(data);
      if (allowRole && data.role !== undefined) patch.role = data.role;
      try {
        await user.update(patch);
        return user;
      } catch (err) {
        throw conflictOnDuplicate(err);
      }
    }

    static async delete_(id) {
      const user = await User.oneById(id);
      if (!user) return false;
      try {
        // the delete rule (ddd.md): RESTRICT — refuse while the user still has postings
        await user.destroy();
      } catch (err) {
        if (err instanceof ForeignKeyConstraintError || isForeignKeyError(err)) {
          throw new Conflict('This user still has job postings. Delete them first.');
        }
        throw err;
      }
      return true;
    }

    /* ---------- passwords ---------- */

    static hashPassword(plain) {
      return bcrypt.hash(String(plain), settings.auth.bcryptRounds);
    }

    /** the user if e-mail and password match, otherwise null — never says which one was wrong */
    static async authenticate(email, password) {
      const user = await User.oneByEmail(email);
      const ok = await bcrypt.compare(String(password || ''), user && user.password_hash ? user.password_hash : DUMMY_HASH);
      return user && user.password_hash && ok ? user : null;
    }

    async setPassword(plain, options = {}) {
      const fields = rules.newPassword({ password: plain });
      if (Object.keys(fields).length) throw new ValidationFailed(fields);
      this.password_hash = await User.hashPassword(plain);
      return this.save(options);
    }

    async markVerified(options = {}) {
      if (!this.email_verified_at) {
        this.email_verified_at = new Date();
        await this.save(options);
      }
      return this;
    }

    get isAdmin() { return this.role === 'admin'; }

    get isVerified() { return Boolean(this.email_verified_at); }

    /** only these fields may come from the outside — never role, never password_hash */
    static pick_(data = {}) {
      const out = {};
      if (data.name !== undefined) out.name = String(data.name).trim();
      if (data.email !== undefined) out.email = String(data.email).trim().toLowerCase();
      const isAlumni = data.isAlumni ?? data.is_alumni;
      if (isAlumni !== undefined) out.is_alumni = [true, 'true', 'on', '1', 1].includes(isAlumni);
      const year = data.graduationYear ?? data.graduation_year;
      if (year !== undefined) out.graduation_year = year === '' || year === null ? null : Number(year);
      if (data.department !== undefined) out.department = String(data.department || '').trim() || null;
      return out;
    }

    /** what goes out on the wire — the password hash never does */
    toJSON() {
      const v = { ...this.get() };
      return {
        id: v.id,
        name: v.name,
        email: v.email,
        role: v.role,
        isAlumni: v.is_alumni,
        graduationYear: v.graduation_year,
        department: v.department,
        emailVerified: Boolean(v.email_verified_at),
        createdAt: v.createdAt,
        ...(v.jobs ? { jobs: v.jobs } : {}),
      };
    }
  }

  User.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true }, // never reused
      name: { type: DataTypes.STRING(120), allowNull: false },
      email: { type: DataTypes.STRING(160), allowNull: false, unique: true },
      password_hash: { type: DataTypes.STRING(100), allowNull: true },
      role: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'graduate', validate: { isIn: [rules.ROLES] } },
      is_alumni: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      graduation_year: { type: DataTypes.INTEGER, allowNull: true },
      department: { type: DataTypes.STRING(120), allowNull: true },
      email_verified_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      modelName: 'user',
      tableName: 'users',
      underscored: true,
      timestamps: true,
    }
  );

  return User;
};
